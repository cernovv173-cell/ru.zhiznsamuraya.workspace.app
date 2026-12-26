import UIKit

final class AppLockScreen: UIView {
    private enum Mode { case setup, locked }

    var onCreatePIN: ((String, String) -> Void)?
    var onUnlockPIN: ((String) -> Void)?
    var onBiometric: ((String) -> Void)?
    var onReset: (() -> Void)?

    private let scrollView = UIScrollView()
    private let card = UIView()
    private let stack = UIStackView()
    private let mark = UILabel()
    private let brand = UILabel()
    private let titleLabel = UILabel()
    private let detailLabel = UILabel()
    private let pinField = UITextField()
    private let confirmationField = UITextField()
    private let messageLabel = UILabel()
    private let primaryButton = UIButton(type: .system)
    private let biometricButton = UIButton(type: .system)
    private let resetButton = UIButton(type: .system)
    private let hintLabel = UILabel()
    private var mode: Mode = .setup
    private var observers: [NSObjectProtocol] = []

    override init(frame: CGRect) {
        super.init(frame: frame)
        buildView()
        observers.append(NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            self?.updateKeyboardInset(notification)
        })
        observers.append(NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillHideNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.scrollView.contentInset.bottom = 0
            self?.scrollView.scrollIndicatorInsets.bottom = 0
        })
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
    }

    func showSetup(message: String) {
        mode = .setup
        titleLabel.text = "Создайте PIN-код"
        detailLabel.text = "Он будет защищать приложение на этом устройстве."
        pinField.placeholder = "Придумайте 6 цифр"
        pinField.accessibilityLabel = "Новый PIN-код"
        confirmationField.isHidden = false
        setButtonTitle(primaryButton, title: "Создать PIN-код")
        biometricButton.isHidden = true
        resetButton.isHidden = true
        hintLabel.isHidden = false
        setMessage(message)
        pinField.text = nil
        confirmationField.text = nil
    }

    func showLocked(biometricEnabled: Bool, biometricAvailable: Bool, biometricName: String, message: String) {
        mode = .locked
        titleLabel.text = "Жизнь самурая"
        detailLabel.text = "Введите PIN-код, чтобы открыть рабочую зону."
        pinField.placeholder = "6 цифр"
        pinField.accessibilityLabel = "PIN-код приложения"
        confirmationField.isHidden = true
        setButtonTitle(primaryButton, title: "Открыть приложение")
        biometricButton.isHidden = !biometricAvailable
        setButtonTitle(
            biometricButton,
            title: biometricEnabled ? "Войти с помощью \(biometricName)" : "Включить \(biometricName)"
        )
        resetButton.isHidden = false
        hintLabel.isHidden = true
        setMessage(message)
        pinField.text = nil
    }

    func setMessage(_ message: String) {
        messageLabel.text = message
        messageLabel.isHidden = message.isEmpty
    }

    @objc private func primaryTapped() {
        switch mode {
        case .setup:
            onCreatePIN?(pinField.text ?? "", confirmationField.text ?? "")
        case .locked:
            onUnlockPIN?(pinField.text ?? "")
        }
    }

    @objc private func biometricTapped() {
        onBiometric?(pinField.text ?? "")
    }

    @objc private func resetTapped() { onReset?() }

    private func buildView() {
        backgroundColor = UIColor(red: 0.965, green: 0.953, blue: 0.925, alpha: 1)
        scrollView.translatesAutoresizingMaskIntoConstraints = false
        scrollView.keyboardDismissMode = .interactive
        scrollView.alwaysBounceVertical = true
        addSubview(scrollView)

        card.translatesAutoresizingMaskIntoConstraints = false
        card.backgroundColor = .secondarySystemBackground
        card.layer.cornerRadius = 24
        card.layer.shadowColor = UIColor.black.cgColor
        card.layer.shadowOpacity = 0.08
        card.layer.shadowRadius = 18
        card.layer.shadowOffset = CGSize(width: 0, height: 8)
        scrollView.addSubview(card)

        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .vertical
        stack.alignment = .fill
        stack.spacing = 13
        card.addSubview(stack)

        mark.text = "侍"
        mark.textColor = UIColor(red: 0.64, green: 0.32, blue: 0.27, alpha: 1)
        mark.font = .systemFont(ofSize: 30, weight: .bold)
        mark.textAlignment = .center
        mark.backgroundColor = UIColor(red: 0.97, green: 0.94, blue: 0.90, alpha: 1)
        mark.layer.cornerRadius = 28
        mark.clipsToBounds = true
        mark.translatesAutoresizingMaskIntoConstraints = false
        mark.heightAnchor.constraint(equalToConstant: 56).isActive = true
        mark.widthAnchor.constraint(equalToConstant: 56).isActive = true
        let markContainer = UIView()
        markContainer.addSubview(mark)
        NSLayoutConstraint.activate([
            mark.centerXAnchor.constraint(equalTo: markContainer.centerXAnchor),
            mark.topAnchor.constraint(equalTo: markContainer.topAnchor),
            mark.bottomAnchor.constraint(equalTo: markContainer.bottomAnchor),
        ])

        brand.text = "ЖИЗНЬ САМУРАЯ"
        brand.font = .systemFont(ofSize: 11, weight: .bold)
        brand.textColor = .secondaryLabel
        brand.textAlignment = .center
        brand.accessibilityTraits = .header

        titleLabel.font = .systemFont(ofSize: 23, weight: .bold)
        titleLabel.textColor = .label
        titleLabel.textAlignment = .center
        titleLabel.numberOfLines = 0

        detailLabel.font = .systemFont(ofSize: 14)
        detailLabel.textColor = .secondaryLabel
        detailLabel.textAlignment = .center
        detailLabel.numberOfLines = 0

        configurePINField(pinField, placeholder: "Придумайте 6 цифр")
        configurePINField(confirmationField, placeholder: "Повторите PIN-код")

        messageLabel.font = .systemFont(ofSize: 13)
        messageLabel.textColor = UIColor(red: 0.64, green: 0.32, blue: 0.27, alpha: 1)
        messageLabel.textAlignment = .center
        messageLabel.numberOfLines = 0

        primaryButton.configuration = buttonConfiguration(title: "Продолжить", primary: true)
        primaryButton.addTarget(self, action: #selector(primaryTapped), for: .touchUpInside)
        biometricButton.configuration = buttonConfiguration(title: "Биометрия", primary: false)
        biometricButton.addTarget(self, action: #selector(biometricTapped), for: .touchUpInside)
        resetButton.setTitle("Забыли PIN? Сбросить приложение", for: .normal)
        resetButton.setTitleColor(.secondaryLabel, for: .normal)
        resetButton.titleLabel?.font = .systemFont(ofSize: 13)
        resetButton.addTarget(self, action: #selector(resetTapped), for: .touchUpInside)

        hintLabel.text = "PIN хранится только на этом устройстве. Для входа и синхронизации используется ваш онлайн-аккаунт."
        hintLabel.font = .systemFont(ofSize: 12)
        hintLabel.textColor = .secondaryLabel
        hintLabel.textAlignment = .center
        hintLabel.numberOfLines = 0

        [markContainer, brand, titleLabel, detailLabel, pinField, confirmationField, messageLabel,
         primaryButton, biometricButton, resetButton, hintLabel].forEach(stack.addArrangedSubview)
        stack.setCustomSpacing(8, after: markContainer)
        stack.setCustomSpacing(6, after: brand)
        stack.setCustomSpacing(18, after: detailLabel)
        stack.setCustomSpacing(4, after: messageLabel)

        NSLayoutConstraint.activate([
            scrollView.leadingAnchor.constraint(equalTo: leadingAnchor),
            scrollView.trailingAnchor.constraint(equalTo: trailingAnchor),
            scrollView.topAnchor.constraint(equalTo: topAnchor),
            scrollView.bottomAnchor.constraint(equalTo: bottomAnchor),
            card.leadingAnchor.constraint(equalTo: scrollView.contentLayoutGuide.leadingAnchor, constant: 22),
            card.trailingAnchor.constraint(equalTo: scrollView.contentLayoutGuide.trailingAnchor, constant: -22),
            card.topAnchor.constraint(equalTo: scrollView.contentLayoutGuide.topAnchor, constant: 24),
            card.bottomAnchor.constraint(equalTo: scrollView.contentLayoutGuide.bottomAnchor, constant: -24),
            card.widthAnchor.constraint(equalTo: scrollView.frameLayoutGuide.widthAnchor, constant: -44),
            stack.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: card.topAnchor, constant: 26),
            stack.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -24),
            primaryButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 48),
            biometricButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 48),
        ])
    }

    private func configurePINField(_ field: UITextField, placeholder: String) {
        field.placeholder = placeholder
        field.borderStyle = .roundedRect
        field.backgroundColor = .tertiarySystemBackground
        field.keyboardType = .numberPad
        field.isSecureTextEntry = true
        field.textContentType = nil
        field.textAlignment = .center
        field.font = .monospacedDigitSystemFont(ofSize: 18, weight: .medium)
        field.accessibilityHint = "Введите ровно шесть цифр"
        field.heightAnchor.constraint(equalToConstant: 50).isActive = true
    }

    private func setButtonTitle(_ button: UIButton, title: String) {
        var configuration = button.configuration
        configuration?.title = title
        button.configuration = configuration
    }

    private func buttonConfiguration(title: String, primary: Bool) -> UIButton.Configuration {
        var configuration = primary ? UIButton.Configuration.filled() : UIButton.Configuration.tinted()
        configuration.title = title
        configuration.cornerStyle = .medium
        configuration.baseBackgroundColor = primary
            ? UIColor(red: 0.64, green: 0.32, blue: 0.27, alpha: 1)
            : UIColor(red: 0.97, green: 0.94, blue: 0.90, alpha: 1)
        configuration.baseForegroundColor = primary ? .white : UIColor(red: 0.64, green: 0.32, blue: 0.27, alpha: 1)
        return configuration
    }

    private func updateKeyboardInset(_ notification: Notification) {
        guard let frame = notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let converted = convert(frame, from: nil)
        let overlap = max(0, bounds.maxY - converted.minY)
        scrollView.contentInset.bottom = overlap
        scrollView.scrollIndicatorInsets.bottom = overlap
    }
}
