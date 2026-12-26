package com.example.webviewapp;

import androidx.activity.OnBackPressedCallback;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.app.AlertDialog;

import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executor;

import org.json.JSONObject;

public final class MainActivity extends FragmentActivity {
    private static final String STATE_WEB_VIEW = "browser_state";
    private static final String STATE_BIOMETRIC_ACTIVE = "biometric_active";
    private static final String STATE_BIOMETRIC_ENROLLMENT = "biometric_enrollment";
    private static final int STRONG_BIOMETRIC = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    private WebView webView;
    private ProgressBar progress;
    private LinearLayout errorView;
    private TextView errorMessage;
    private LinearLayout browser;
    private AppLockScreen lockScreen;
    private AppLockStore lockStore;
    private BiometricPrompt biometricPrompt;
    private Bundle pendingBrowserState;
    private String homeUrl;
    private boolean navigationFailed;
    private boolean browserStarted;
    private boolean appUnlocked;
    private boolean biometricPromptActive;
    private boolean enableBiometricAfterPrompt;
    private boolean resettingLocalApp;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        lockStore = new AppLockStore(this);
        pendingBrowserState = state == null ? null : state.getBundle(STATE_WEB_VIEW);
        biometricPromptActive = state != null && state.getBoolean(STATE_BIOMETRIC_ACTIVE, false);
        enableBiometricAfterPrompt = state != null && state.getBoolean(STATE_BIOMETRIC_ENROLLMENT, false);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });

        FrameLayout content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        browser = new LinearLayout(this);
        browser.setOrientation(LinearLayout.VERTICAL);
        content.addView(browser, new FrameLayout.LayoutParams(-1, -1));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        browser.addView(progress, new LinearLayout.LayoutParams(-1, -2));
        errorView = new LinearLayout(this);
        errorView.setOrientation(LinearLayout.VERTICAL);
        errorMessage = new TextView(this);
        errorView.addView(errorMessage);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> retryPage());
        errorView.addView(retry);
        errorView.setVisibility(View.GONE);
        browser.addView(errorView);

        webView = new WebView(this);
        browser.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new BrowserClient(this));
        webView.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
            }
        });

        lockScreen = new AppLockScreen(this, new AppLockScreen.Actions() {
            @Override public void onCreatePin(String pin, String confirmation) {
                createPin(pin, confirmation);
            }
            @Override public void onUnlockPin(String pin) {
                unlockWithPin(pin);
            }
            @Override public void onBiometric(String pin) {
                startBiometric(pin);
            }
            @Override public void onReset() {
                confirmReset();
            }
        });
        content.addView(lockScreen, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        loadWebsiteConfiguration();
        createBiometricPrompt();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { navigateBack(); }
        });
        showInitialGate();
    }

    private void loadWebsiteConfiguration() {
        try (InputStream stream = getAssets().open("mobile.json")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int count;
            while ((count = stream.read(buffer)) != -1) bytes.write(buffer, 0, count);
            String json = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
            homeUrl = new JSONObject(json).getString("url");
            Uri uri = Uri.parse(homeUrl);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) {
                throw new IllegalArgumentException("Expected an HTTPS URL without credentials");
            }
        } catch (Exception error) {
            homeUrl = null;
            showError(R.string.config_error);
        }
    }

    private void showInitialGate() {
        appUnlocked = false;
        browser.setVisibility(View.GONE);
        lockScreen.setVisibility(View.VISIBLE);
        if (lockStore.hasPin()) {
            lockScreen.showLocked(lockStore.isBiometricEnabled(), isStrongBiometricAvailable(), "");
        } else {
            lockScreen.showSetup(homeUrl == null ? getString(R.string.config_error) : "");
        }
    }

    private void createBiometricPrompt() {
        Executor executor = ContextCompat.getMainExecutor(this);
        biometricPrompt = new BiometricPrompt(this, executor, new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                biometricPromptActive = false;
                boolean wasEnrollment = enableBiometricAfterPrompt;
                enableBiometricAfterPrompt = false;
                try {
                    if (wasEnrollment) lockStore.setBiometricEnabled(true);
                    unlockApp();
                } catch (Exception error) {
                    lockScreen.setMessage("Не удалось сохранить настройку биометрии. Войдите по PIN-коду.");
                }
            }

            @Override public void onAuthenticationFailed() {
                lockScreen.setMessage("Не удалось распознать биометрию. Попробуйте ещё раз или введите PIN.");
            }

            @Override public void onAuthenticationError(int errorCode, CharSequence errString) {
                biometricPromptActive = false;
                enableBiometricAfterPrompt = false;
                lockScreen.setMessage("Вход по биометрии отменён. Введите PIN-код.");
            }
        });
    }

    private boolean isStrongBiometricAvailable() {
        return BiometricManager.from(this).canAuthenticate(STRONG_BIOMETRIC)
            == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private void createPin(String pin, String confirmation) {
        if (pin == null || !pin.matches("\\d{6}")) {
            lockScreen.setMessage("PIN-код должен состоять ровно из 6 цифр.");
            return;
        }
        if (!pin.equals(confirmation)) {
            lockScreen.setMessage("PIN-коды не совпадают. Повторите ввод.");
            return;
        }
        if (pin.matches("(\\d)\\1{5}") || "012345".equals(pin) || "123456".equals(pin)
            || "654321".equals(pin) || "543210".equals(pin)) {
            lockScreen.setMessage("Выберите менее простой PIN-код.");
            return;
        }
        try {
            lockStore.setPin(pin);
            lockScreen.showLocked(false, isStrongBiometricAvailable(), "PIN-код создан.");
            if (isStrongBiometricAvailable()) {
                new AlertDialog.Builder(this)
                    .setTitle("Включить вход по биометрии?")
                    .setMessage("Можно использовать системный отпечаток пальца или распознавание лица. PIN останется запасным способом входа.")
                    .setPositiveButton("Включить", (dialog, which) -> showBiometricPrompt(true))
                    .setNegativeButton("Только PIN", (dialog, which) -> unlockApp())
                    .setOnCancelListener(dialog -> unlockApp())
                    .show();
            } else {
                unlockApp();
            }
        } catch (Exception error) {
            lockScreen.showSetup("Не удалось сохранить PIN. Попробуйте ещё раз.");
        }
    }

    private void unlockWithPin(String pin) {
        if (resettingLocalApp) {
            lockScreen.setMessage("Сброс приложения ещё выполняется. Подождите.");
            return;
        }
        try {
            if (lockStore.getLockoutRemainingMs() > 0) {
                lockScreen.setMessage("Слишком много попыток. Подождите " + formatSeconds(lockStore.getLockoutRemainingMs()) + " сек.");
                return;
            }
            if (lockStore.verifyPin(pin)) {
                unlockApp();
                return;
            }
            long remaining = lockStore.getLockoutRemainingMs();
            lockScreen.setMessage(remaining > 0
                ? "Слишком много попыток. Подождите " + formatSeconds(remaining) + " сек."
                : "Неверный PIN-код. Попробуйте ещё раз.");
        } catch (Exception error) {
            lockScreen.setMessage("Не удалось проверить PIN. Если проблема повторится, сбросьте приложение.");
        }
    }

    private void startBiometric(String pin) {
        if (resettingLocalApp) {
            lockScreen.setMessage("Сброс приложения ещё выполняется. Подождите.");
            return;
        }
        boolean enabled = lockStore.isBiometricEnabled();
        if (!isStrongBiometricAvailable()) {
            lockScreen.setMessage("На этом устройстве нет доступной биометрии с требуемым уровнем защиты. Войдите по PIN.");
            return;
        }
        if (!enabled) {
            try {
                if (lockStore.getLockoutRemainingMs() > 0) {
                    lockScreen.setMessage("Слишком много попыток. Подождите " + formatSeconds(lockStore.getLockoutRemainingMs()) + " сек.");
                    return;
                }
                if (!lockStore.verifyPin(pin)) {
                    lockScreen.setMessage("Введите правильный PIN, чтобы включить биометрию.");
                    return;
                }
            } catch (Exception error) {
                lockScreen.setMessage("Не удалось проверить PIN. Используйте сброс приложения.");
                return;
            }
        }
        showBiometricPrompt(!enabled);
    }

    private void showBiometricPrompt(boolean enrollAfterSuccess) {
        enableBiometricAfterPrompt = enrollAfterSuccess;
        biometricPromptActive = true;
        try {
            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(enrollAfterSuccess ? "Включить биометрию" : "Вход в рабочую зону")
                .setSubtitle("Подтвердите личность на этом устройстве")
                .setAllowedAuthenticators(STRONG_BIOMETRIC)
                .setNegativeButtonText("Использовать PIN")
                .build();
            biometricPrompt.authenticate(promptInfo);
        } catch (RuntimeException error) {
            biometricPromptActive = false;
            enableBiometricAfterPrompt = false;
            lockScreen.setMessage("Биометрия сейчас недоступна. Войдите по PIN-коду.");
        }
    }

    private void unlockApp() {
        appUnlocked = true;
        lockScreen.setVisibility(View.GONE);
        browser.setVisibility(View.VISIBLE);
        webView.onResume();
        if (browserStarted) return;
        if (pendingBrowserState != null) {
            WebView.WebBackForwardList restored = webView.restoreState(pendingBrowserState);
            pendingBrowserState = null;
            String restoredUrl = restored == null || restored.getCurrentItem() == null
                ? null : restored.getCurrentItem().getUrl();
            if (restoredUrl != null && "https".equals(Uri.parse(restoredUrl).getScheme())) {
                browserStarted = true;
                return;
            }
        }
        if (homeUrl != null) {
            browserStarted = true;
            webView.loadUrl(homeUrl);
        }
    }

    private void confirmReset() {
        new AlertDialog.Builder(this)
            .setTitle("Сбросить приложение?")
            .setMessage("Удалятся PIN, биометрическая настройка и сохранённый вход на этом устройстве. Данные и аккаунт на сайте не удаляются.")
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сбросить", (dialog, which) -> resetLocalApp())
            .show();
    }

    private void resetLocalApp() {
        if (resettingLocalApp) return;
        resettingLocalApp = true;
        appUnlocked = false;
        browserStarted = false;
        pendingBrowserState = null;
        browser.setVisibility(View.GONE);
        lockScreen.setMessage("Удаляем сохранённый вход и настройки на этом устройстве…");

        webView.stopLoading();
        webView.clearCache(true);
        webView.clearHistory();
        webView.clearFormData();
        WebStorage.getInstance().deleteAllData();
        CookieManager cookies = CookieManager.getInstance();
        cookies.removeAllCookies(removed -> new Handler(Looper.getMainLooper()).post(() -> {
            cookies.flush();
            try {
                lockStore.clear();
            } catch (Exception error) {
                resettingLocalApp = false;
                if (lockStore.hasPin()) {
                    lockScreen.showLocked(lockStore.isBiometricEnabled(), isStrongBiometricAvailable(),
                        "Не удалось удалить всё. Старый PIN сохранён; повторите сброс.");
                } else {
                    lockScreen.showSetup("Защита очищена. Создайте новый PIN-код.");
                }
                lockScreen.setVisibility(View.VISIBLE);
                return;
            }
            resettingLocalApp = false;
            lockScreen.showSetup("Сброс завершён. Войдите на сайт заново после создания PIN.");
            lockScreen.setVisibility(View.VISIBLE);
        }));
    }

    private String formatSeconds(long milliseconds) {
        return Long.toString(Math.max(1L, (milliseconds + 999L) / 1000L));
    }

    boolean handleNavigation(Uri uri) {
        if ("https".equals(uri.getScheme())) return false;
        String scheme = uri.getScheme();
        if ("tel".equals(scheme) || "mailto".equals(scheme) || "sms".equals(scheme)) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
            catch (ActivityNotFoundException ignored) { /* No handler installed on this device. */ }
        }
        return true;
    }

    void beginNavigation() {
        navigationFailed = false;
        errorView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        progress.setVisibility(View.VISIBLE);
    }

    void finishNavigation() {
        progress.setVisibility(View.GONE);
        if (!navigationFailed) errorView.setVisibility(View.GONE);
    }

    void showError(int message) {
        navigationFailed = true;
        progress.setVisibility(View.GONE);
        webView.setVisibility(View.GONE);
        errorMessage.setText(message);
        errorView.setVisibility(View.VISIBLE);
    }

    private void retryPage() {
        if (homeUrl == null) return;
        String current = webView.getUrl();
        webView.loadUrl(current != null && "https".equals(Uri.parse(current).getScheme()) ? current : homeUrl);
    }

    private void navigateBack() {
        if (!appUnlocked) {
            finish();
        } else if (webView.canGoBack()) {
            webView.goBack();
        } else {
            finish();
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        if (webView != null && browserStarted) {
            Bundle browserState = new Bundle();
            webView.saveState(browserState);
            state.putBundle(STATE_WEB_VIEW, browserState);
        }
        state.putBoolean(STATE_BIOMETRIC_ACTIVE, biometricPromptActive);
        state.putBoolean(STATE_BIOMETRIC_ENROLLMENT, enableBiometricAfterPrompt);
        super.onSaveInstanceState(state);
    }

    @Override protected void onPause() {
        if (appUnlocked) {
            appUnlocked = false;
            browser.setVisibility(View.GONE);
            lockScreen.showLocked(lockStore.isBiometricEnabled(), isStrongBiometricAvailable(), "");
            lockScreen.setVisibility(View.VISIBLE);
        }
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (webView != null && appUnlocked) webView.onResume();
    }

    @Override protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
