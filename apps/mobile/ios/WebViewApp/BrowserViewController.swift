import UIKit
import WebKit

final class BrowserViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let webView = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let errorLabel = UILabel()
    private let retryButton = UIButton(type: .system)
    private let errorStack = UIStackView()
    private let lockStore = AppLockStore()
    private var lockScreen: AppLockScreen!
    private var homeURL: URL?
    private var failedURL: URL?
    private var browserStarted = false
    private var isUnlocked = false
    private var authenticationInProgress = false
    private var resettingLocalApp = false
    private lazy var backButton = UIBarButtonItem(title: "Назад", style: .plain, target: self, action: #selector(goBack))
    private lazy var forwardButton = UIBarButtonItem(title: "Вперёд", style: .plain, target: self, action: #selector(goForward))

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        title = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String
        navigationController?.setNavigationBarHidden(true, animated: false)
        navigationController?.setToolbarHidden(true, animated: false)

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)

        spinner.hidesWhenStopped = true
        navigationItem.rightBarButtonItem = UIBarButtonItem(customView: spinner)
        toolbarItems = [backButton, forwardButton, UIBarButtonItem(systemItem: .flexibleSpace),
                        UIBarButtonItem(barButtonSystemItem: .refresh, target: self, action: #selector(reload))]

        errorLabel.numberOfLines = 0
        errorLabel.textAlignment = .center
        retryButton.setTitle("Повторить", for: .normal)
        retryButton.addTarget(self, action: #selector(reload), for: .touchUpInside)
        errorStack.axis = .vertical
        errorStack.spacing = 16
        errorStack.addArrangedSubview(errorLabel)
        errorStack.addArrangedSubview(retryButton)
        errorStack.translatesAutoresizingMaskIntoConstraints = false
        errorStack.isHidden = true
        view.addSubview(errorStack)

        lockScreen = AppLockScreen(frame: .zero)
        lockScreen.translatesAutoresizingMaskIntoConstraints = false
        lockScreen.onCreatePIN = { [weak self] pin, confirmation in self?.createPIN(pin, confirmation: confirmation) }
        lockScreen.onUnlockPIN = { [weak self] pin in self?.unlockWithPIN(pin) }
        lockScreen.onBiometric = { [weak self] pin in self?.handleBiometricButton(pin: pin) }
        lockScreen.onReset = { [weak self] in self?.confirmReset() }
        view.addSubview(lockScreen)

        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            errorStack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
            errorStack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            errorStack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24),
            lockScreen.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            lockScreen.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            lockScreen.topAnchor.constraint(equalTo: view.topAnchor),
            lockScreen.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        NotificationCenter.default.addObserver(
            self,
            selector: #selector(applicationWillResignActive),
            name: UIApplication.willResignActiveNotification,
            object: nil
        )
        updateNavigation()
        do {
            homeURL = try WebsiteConfiguration.load()
        } catch {
            showError("Укажите корректный HTTPS-адрес в config/mobile.json.")
            retryButton.isEnabled = false
        }
        showInitialGate()
    }

    @objc private func applicationWillResignActive() {
        guard isUnlocked, !authenticationInProgress else { return }
        lockApp()
    }

    @objc private func goBack() { webView.goBack() }
    @objc private func goForward() { webView.goForward() }
    @objc private func reload() {
        guard let url = failedURL ?? webView.url ?? homeURL else { return }
        webView.load(URLRequest(url: url))
    }

    private func showInitialGate() {
        isUnlocked = false
        webView.isHidden = true
        lockScreen.isHidden = false
        if lockStore.hasPIN {
            showLocked(message: "")
        } else {
            lockScreen.showSetup(message: homeURL == nil ? "Не удалось загрузить адрес сайта из настройки приложения." : "")
        }
    }

    private func showLocked(message: String) {
        lockScreen.showLocked(
            biometricEnabled: lockStore.isBiometricEnabled,
            biometricAvailable: lockStore.canUseBiometrics(),
            biometricName: lockStore.biometricName,
            message: message
        )
    }

    private func createPIN(_ pin: String, confirmation: String) {
        guard pin.range(of: "^[0-9]{6}$", options: .regularExpression) != nil else {
            lockScreen.setMessage("PIN-код должен состоять ровно из 6 цифр.")
            return
        }
        guard pin == confirmation else {
            lockScreen.setMessage("PIN-коды не совпадают. Повторите ввод.")
            return
        }
        if pin.range(of: "^(.)\\1{5}$", options: .regularExpression) != nil
            || ["012345", "123456", "654321", "543210"].contains(pin) {
            lockScreen.setMessage("Выберите менее простой PIN-код.")
            return
        }

        do {
            try lockStore.setPIN(pin)
            showLocked(message: "PIN-код создан.")
            if lockStore.canUseBiometrics() {
                let alert = UIAlertController(
                    title: "Включить \(lockStore.biometricName)?",
                    message: "Можно использовать системную биометрию. PIN останется запасным способом входа.",
                    preferredStyle: .alert
                )
                alert.addAction(UIAlertAction(title: "Включить", style: .default) { [weak self] _ in
                    self?.startBiometricEnrollment()
                })
                alert.addAction(UIAlertAction(title: "Позже", style: .cancel) { [weak self] _ in
                    self?.unlockApp()
                })
                present(alert, animated: true)
            } else {
                unlockApp()
            }
        } catch {
            lockScreen.showSetup(message: "Не удалось безопасно сохранить PIN. Попробуйте ещё раз.")
        }
    }

    private func unlockWithPIN(_ pin: String) {
        guard !resettingLocalApp else {
            lockScreen.setMessage("Сброс приложения ещё выполняется. Подождите.")
            return
        }
        if lockStore.lockoutRemaining > 0 {
            lockScreen.setMessage("Слишком много попыток. Подождите \(Int(ceil(lockStore.lockoutRemaining))) сек.")
            return
        }
        do {
            if try lockStore.verifyPIN(pin) {
                unlockApp()
                return
            }
            let remaining = lockStore.lockoutRemaining
            lockScreen.setMessage(remaining > 0
                ? "Слишком много попыток. Подождите \(Int(ceil(remaining))) сек."
                : "Неверный PIN-код. Попробуйте ещё раз.")
        } catch {
            lockScreen.setMessage("Не удалось проверить PIN. Если проблема повторится, сбросьте приложение.")
        }
    }

    private func handleBiometricButton(pin: String) {
        guard !resettingLocalApp else {
            lockScreen.setMessage("Сброс приложения ещё выполняется. Подождите.")
            return
        }
        if lockStore.isBiometricEnabled {
            startBiometricUnlock()
            return
        }
        guard lockStore.lockoutRemaining == 0 else {
            lockScreen.setMessage("Слишком много попыток. Подождите \(Int(ceil(lockStore.lockoutRemaining))) сек.")
            return
        }
        do {
            guard try lockStore.verifyPIN(pin) else {
                lockScreen.setMessage("Введите правильный PIN, чтобы включить биометрию.")
                return
            }
            startBiometricEnrollment()
        } catch {
            lockScreen.setMessage("Не удалось проверить PIN. Используйте сброс приложения.")
        }
    }

    private func startBiometricEnrollment() {
        authenticationInProgress = true
        lockStore.enrollBiometrically { [weak self] succeeded, message in
            guard let self else { return }
            self.authenticationInProgress = false
            if succeeded {
                self.unlockApp()
            } else {
                self.lockScreen.setMessage(message ?? "Не удалось включить биометрию. Войдите по PIN-коду.")
            }
        }
    }

    private func startBiometricUnlock() {
        authenticationInProgress = true
        lockStore.authenticateBiometrically { [weak self] succeeded, message in
            guard let self else { return }
            self.authenticationInProgress = false
            if succeeded {
                self.unlockApp()
            } else {
                self.lockScreen.setMessage(message ?? "Не удалось подтвердить личность. Введите PIN-код.")
            }
        }
    }

    private func unlockApp() {
        isUnlocked = true
        lockScreen.isHidden = true
        navigationController?.setNavigationBarHidden(false, animated: false)
        navigationController?.setToolbarHidden(false, animated: false)
        if !browserStarted {
            browserStarted = true
            if let homeURL {
                webView.isHidden = false
                webView.load(URLRequest(url: homeURL))
            } else {
                showError("Не удалось загрузить адрес сайта. Проверьте конфигурацию приложения.")
            }
        } else if failedURL == nil && errorStack.isHidden {
            webView.isHidden = false
        }
        updateNavigation()
    }

    private func lockApp() {
        isUnlocked = false
        webView.stopLoading()
        webView.isHidden = true
        lockScreen.isHidden = false
        showLocked(message: "")
        navigationController?.setNavigationBarHidden(true, animated: false)
        navigationController?.setToolbarHidden(true, animated: false)
    }

    private func confirmReset() {
        let alert = UIAlertController(
            title: "Сбросить приложение?",
            message: "Удалятся PIN, настройка биометрии и сохранённый вход на этом устройстве. Аккаунт и данные сайта не удаляются.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "Отмена", style: .cancel))
        alert.addAction(UIAlertAction(title: "Сбросить", style: .destructive) { [weak self] _ in
            self?.resetLocalApp()
        })
        present(alert, animated: true)
    }

    private func resetLocalApp() {
        guard !resettingLocalApp else { return }
        resettingLocalApp = true
        isUnlocked = false
        browserStarted = false
        failedURL = nil
        webView.stopLoading()
        webView.isHidden = true
        errorStack.isHidden = true
        lockScreen.setMessage("Удаляем сохранённый вход и настройки на этом устройстве…")
        lockScreen.isUserInteractionEnabled = false
        WKWebsiteDataStore.default().removeData(
            ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
            modifiedSince: Date.distantPast
        ) { [weak self] in
            DispatchQueue.main.async {
                guard let self else { return }
                do {
                    try self.lockStore.clear()
                    self.resettingLocalApp = false
                    self.lockScreen.isUserInteractionEnabled = true
                    self.lockScreen.showSetup(message: "Сброс завершён. После создания PIN войдите на сайт заново.")
                } catch {
                    self.resettingLocalApp = false
                    self.lockScreen.isUserInteractionEnabled = true
                    if self.lockStore.hasPIN {
                        self.showLocked(message: "Не удалось полностью сбросить защиту. PIN оставлен; повторите сброс.")
                    } else {
                        self.lockScreen.showSetup(message: "Сброс завершён. Создайте PIN заново.")
                    }
                }
            }
        }
    }

    private func updateNavigation() {
        backButton.isEnabled = webView.canGoBack
        forwardButton.isEnabled = webView.canGoForward
    }

    private func showError(_ message: String) {
        spinner.stopAnimating()
        webView.isHidden = true
        errorLabel.text = message
        errorStack.isHidden = false
        updateNavigation()
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        errorStack.isHidden = true
        webView.isHidden = false
        spinner.startAnimating()
        updateNavigation()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        spinner.stopAnimating()
        failedURL = nil
        updateNavigation()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleFailure(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleFailure(error)
    }

    private func handleFailure(_ error: Error) {
        let nativeError = error as NSError
        if nativeError.domain == NSURLErrorDomain && nativeError.code == NSURLErrorCancelled { return }
        if let url = nativeError.userInfo[NSURLErrorFailingURLErrorKey] as? URL, url.scheme == "https" {
            failedURL = url
        }
        showError("Не удалось загрузить страницу. Проверьте подключение и попробуйте снова.")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        showError("Страница перестала отвечать. Попробуйте загрузить её снова.")
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if url.scheme == "https" { decisionHandler(.allow); return }
        if ["tel", "mailto", "sms"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url, options: [:])
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, navigationAction.request.url?.scheme == "https" {
            webView.load(navigationAction.request)
        }
        return nil
    }
}
