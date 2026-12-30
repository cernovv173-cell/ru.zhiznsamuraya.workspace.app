package ru.zhiznsamuraya.workspace.app;

import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.fragment.app.FragmentActivity;

public final class MainActivity extends FragmentActivity {
    private static final int SCREEN_WEB = 0;
    private static final int SCREEN_SETTINGS = 1;
    private static final int SCREEN_LOCK = 2;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable inactivityLock = this::lockApp;
    private final Runnable androidUpdateCheckLoop = this::checkForAndroidUpdate;

    private AppSettings appSettings;
    private ThemePalette palette;
    private AdminSiteView adminSite;
    private WebView webView;
    private ProgressBar progress;
    private LinearLayout errorPanel;
    private TextView errorMessage;
    private LinearLayout root;
    private LinearLayout toolbar;
    private TextView toolbarTitle;
    private Button toolbarAction;
    private FrameLayout content;
    private PinGateView pinGate;
    private BiometricAccess biometricAccess;
    private AndroidUpdateManager androidUpdateManager;
    private int screen = SCREEN_WEB;
    private int screenBeforeLock = SCREEN_WEB;
    private boolean setupMode;
    private boolean unlocked;
    private boolean pageHasError;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        appSettings = new AppSettings(this);
        palette = ThemePalette.fromId(appSettings.getThemeId());
        buildScreen();
        configureAdminSite(state);
        createBiometricAccess();
        applyTheme();

        if (appSettings.hasPin()) {
            showGate(false);
            if (appSettings.isBiometricEnabled() && canUseBiometrics()) {
                content.post(() -> biometricAccess.authenticateForUnlock());
            }
        } else {
            showGate(true);
        }
    }

    private void buildScreen() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(palette.background);

        toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(18), dp(6), dp(12), dp(6));
        toolbarTitle = new TextView(this);
        toolbarTitle.setText("Жизнь самурая");
        toolbarTitle.setTextSize(17);
        toolbarTitle.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        toolbar.addView(toolbarTitle, new LinearLayout.LayoutParams(0, -2, 1f));
        toolbarAction = new Button(this);
        toolbarAction.setAllCaps(false);
        toolbarAction.setText("Настройки");
        toolbarAction.setOnClickListener(view -> showSettingsScreen());
        toolbar.addView(toolbarAction, new LinearLayout.LayoutParams(-2, dp(48)));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(58)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setVisibility(View.GONE);
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1f));
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER_VERTICAL);
        errorPanel.setPadding(dp(28), dp(28), dp(28), dp(28));
        errorPanel.setVisibility(View.GONE);
        errorMessage = new TextView(this);
        errorMessage.setTextSize(16);
        errorPanel.addView(errorMessage, new LinearLayout.LayoutParams(-1, -2));
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(view -> {
            if (!adminSite.isConfigured()) {
                pageHasError = true;
                errorMessage.setText(getString(R.string.config_error));
                return;
            }
            pageHasError = false;
            showWebScreen(false);
            adminSite.retry();
        });
        errorPanel.addView(retry, new LinearLayout.LayoutParams(-2, -2));
        setContentView(root);
    }

    private void configureAdminSite(Bundle state) {
        adminSite = new AdminSiteView(this, state, new AdminSiteView.Listener() {
            @Override
            public void onProgressChanged(int value) {
                if (screen != SCREEN_WEB) return;
                progress.setProgress(value);
                progress.setVisibility(value >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public void onPageStarted() {
                pageHasError = false;
                if (screen == SCREEN_WEB) {
                    webView.setVisibility(View.VISIBLE);
                    errorPanel.setVisibility(View.GONE);
                    progress.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onPageFinished() {
                progress.setVisibility(View.GONE);
                if (unlocked && screen == SCREEN_WEB) checkForAndroidUpdate();
            }

            @Override
            public void onMainFrameError() {
                pageHasError = true;
                errorMessage.setText(getString(R.string.connection_error));
                progress.setVisibility(View.GONE);
                if (screen == SCREEN_WEB) {
                    webView.setVisibility(View.GONE);
                    errorPanel.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onExternalActionUnavailable() {
                Toast.makeText(MainActivity.this, "На устройстве нет приложения для этого действия", Toast.LENGTH_SHORT).show();
            }
        });
        webView = adminSite.getWebView();
        content.addView(webView, 0, new FrameLayout.LayoutParams(-1, -1));
        androidUpdateManager = new AndroidUpdateManager(
            this,
            adminSite,
            release -> showAndroidUpdatePrompt(release)
        );
        if (!adminSite.isConfigured()) {
            pageHasError = true;
            errorMessage.setText(getString(R.string.config_error));
        }
    }

    private void createBiometricAccess() {
        biometricAccess = new BiometricAccess(this, new BiometricAccess.Listener() {
            @Override
            public void onEnabled() {
                appSettings.setBiometricEnabled(true);
                Toast.makeText(MainActivity.this, "Биометрия включена", Toast.LENGTH_SHORT).show();
                showSettingsScreen();
            }

            @Override
            public void onUnlocked() {
                appSettings.clearPinFailureCount();
                unlockApp();
            }

            @Override
            public void onUnlockMessage(String message) {
                if (pinGate != null && screen == SCREEN_LOCK) pinGate.showMessage(message);
            }

            @Override
            public void onEnrollmentRequired() {
                appSettings.setBiometricEnabled(false);
                showSettingsScreen();
            }
        });
    }

    private boolean canUseBiometrics() {
        return biometricAccess != null && biometricAccess.isAvailable();
    }

    private void applyTheme() {
        palette = ThemePalette.fromId(appSettings.getThemeId());
        getWindow().setStatusBarColor(palette.background);
        getWindow().setNavigationBarColor(palette.background);
        View decor = getWindow().getDecorView();
        int flags = decor.getSystemUiVisibility();
        if (palette.lightSystemBars) {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        } else {
            flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
        decor.setSystemUiVisibility(flags);
        if (root != null) root.setBackgroundColor(palette.background);
        if (toolbar != null) toolbar.setBackgroundColor(palette.card);
        if (toolbarTitle != null) toolbarTitle.setTextColor(palette.text);
        if (toolbarAction != null) {
            toolbarAction.setTextColor(palette.accent);
            toolbarAction.setBackgroundColor(Color.TRANSPARENT);
        }
        if (webView != null) webView.setBackgroundColor(palette.background);
        if (errorPanel != null) errorPanel.setBackgroundColor(palette.background);
        if (errorMessage != null) errorMessage.setTextColor(palette.text);
    }

    private void showSettingsScreen() {
        if (!unlocked || !appSettings.hasPin()) return;
        handler.removeCallbacks(androidUpdateCheckLoop);
        screen = SCREEN_SETTINGS;
        progress.setVisibility(View.GONE);
        toolbar.setVisibility(View.VISIBLE);
        toolbarTitle.setText("Настройки");
        toolbarAction.setText("Назад");
        toolbarAction.setOnClickListener(view -> showWebScreen(true));
        content.removeAllViews();
        SettingsScreen settingsView = new SettingsScreen(this, appSettings, palette, new SettingsScreen.Listener() {
            @Override
            public void onChangePinRequested() {
                pinDialogs().requestCurrentPin(() -> pinDialogs().showNewPinDialog(MainActivity.this::showSettingsScreen));
            }

            @Override
            public void onDisablePinRequested() {
                pinDialogs().requestCurrentPin(() -> pinDialogs().confirmDisablePin(MainActivity.this::onPinDisabled));
            }

            @Override
            public void onBiometricChanged(boolean enabled) {
                if (enabled) {
                    showSettingsScreen();
                    biometricAccess.authenticateForEnable();
                } else {
                    appSettings.setBiometricEnabled(false);
                    showSettingsScreen();
                }
            }

            @Override
            public void onAutoLockChanged(long durationMillis) {
                appSettings.setAutoLockMillis(durationMillis);
                scheduleInactivityLock();
                showSettingsScreen();
            }

            @Override
            public void onThemeChanged(String themeId) {
                appSettings.setThemeId(themeId);
                applyTheme();
                showSettingsScreen();
            }

            @Override
            public void onTaskRemindersChanged(boolean enabled) {
                appSettings.setTaskRemindersEnabled(enabled);
                AdminNotifications.scheduleDailyTaskReminder(MainActivity.this, appSettings);
                showSettingsScreen();
            }

            @Override
            public void onSyncAlertsChanged(boolean enabled) {
                appSettings.setSyncAlertsEnabled(enabled);
                showSettingsScreen();
            }

            @Override
            public void onReminderHourChanged(int hour) {
                appSettings.setReminderHour(hour);
                AdminNotifications.scheduleDailyTaskReminder(MainActivity.this, appSettings);
                showSettingsScreen();
            }

            @Override
            public void onLockNowRequested() {
                lockApp();
            }

            @Override
            public boolean canUseBiometrics() {
                return MainActivity.this.canUseBiometrics();
            }
        });
        content.addView(settingsView, new FrameLayout.LayoutParams(-1, -1));
    }

    private PinSecurityDialogs pinDialogs() {
        return new PinSecurityDialogs(this, appSettings, palette);
    }

    private void onPinDisabled() {
        handler.removeCallbacks(inactivityLock);
        unlocked = true;
        appSettings.setBackgroundAt(0L);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        Toast.makeText(this, "Локальная защита PIN-кодом отключена", Toast.LENGTH_SHORT).show();
        showWebScreen(true);
    }

    private void showWebScreen(boolean loadIfNeeded) {
        screen = SCREEN_WEB;
        applyTheme();
        toolbar.setVisibility(View.VISIBLE);
        toolbarTitle.setText("Жизнь самурая");
        toolbarAction.setText("Настройки");
        toolbarAction.setOnClickListener(view -> showSettingsScreen());
        content.removeAllViews();
        if (pageHasError) {
            progress.setVisibility(View.GONE);
            errorPanel.setVisibility(View.VISIBLE);
            webView.setVisibility(View.GONE);
            content.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
        } else {
            errorPanel.setVisibility(View.GONE);
            webView.setVisibility(View.VISIBLE);
            content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
            if (loadIfNeeded) adminSite.loadIfNeeded();
            checkForAndroidUpdate();
        }
    }

    private void showGate(boolean isSetup) {
        screen = SCREEN_LOCK;
        progress.setVisibility(View.GONE);
        setupMode = isSetup;
        pinGate = new PinGateView(
            this,
            palette,
            isSetup,
            !isSetup && appSettings.isBiometricEnabled() && canUseBiometrics(),
            new PinGateView.Listener() {
                @Override
                public void onPinSubmitted(String pin, String confirmation) {
                    handlePinSubmission(pin);
                }

                @Override
                public void onBiometricRequested() {
                    biometricAccess.authenticateForUnlock();
                }
            }
        );
        toolbar.setVisibility(View.GONE);
        content.removeAllViews();
        content.addView(pinGate, new FrameLayout.LayoutParams(-1, -1));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void handlePinSubmission(String pin) {
        if (setupMode) {
            try {
                appSettings.savePin(pin);
                if (!appSettings.hasBiometricPreference()) {
                    appSettings.setBiometricEnabled(canUseBiometrics());
                }
                unlocked = true;
                setupMode = false;
                screenBeforeLock = SCREEN_WEB;
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                showWebScreen(true);
                scheduleInactivityLock();
            } catch (RuntimeException exception) {
                pinGate.showMessage("Не удалось сохранить PIN-код. Попробуйте ещё раз.");
            }
            return;
        }

        long now = System.currentTimeMillis();
        long remaining = appSettings.getPinLockoutRemainingMillis(now);
        if (remaining > 0L) {
            pinGate.showMessage("Слишком много попыток. Подождите " + secondsText(remaining) + ".");
            return;
        }
        try {
            if (appSettings.verifyPin(pin)) {
                appSettings.clearPinFailureCount();
                unlockApp();
                return;
            }
        } catch (RuntimeException exception) {
            pinGate.showMessage("Не удалось проверить PIN-код. Перезапустите приложение.");
            return;
        }
        long lockout = appSettings.recordFailedPinAttempt(now);
        pinGate.showMessage(lockout > 0L
            ? "Слишком много ошибок. Попробуйте через " + secondsText(lockout) + "."
            : "Неверный PIN-код. Попробуйте ещё раз.");
    }

    private void lockApp() {
        if (!appSettings.hasPin() || !unlocked || screen == SCREEN_LOCK) return;
        handler.removeCallbacks(inactivityLock);
        handler.removeCallbacks(androidUpdateCheckLoop);
        screenBeforeLock = screen;
        unlocked = false;
        setupMode = false;
        showGate(false);
        if (appSettings.isBiometricEnabled() && canUseBiometrics()) {
            content.post(() -> biometricAccess.authenticateForUnlock());
        }
    }

    private void unlockApp() {
        unlocked = true;
        setupMode = false;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        appSettings.setBackgroundAt(0L);
        int nextScreen = screenBeforeLock;
        screenBeforeLock = SCREEN_WEB;
        if (nextScreen == SCREEN_SETTINGS) showSettingsScreen();
        else showWebScreen(true);
        if (androidUpdateManager != null) androidUpdateManager.onResume();
        scheduleInactivityLock();
    }

    private void scheduleInactivityLock() {
        handler.removeCallbacks(inactivityLock);
        if (!unlocked || !appSettings.hasPin()) return;
        long timeout = appSettings.getAutoLockMillis();
        if (timeout == AppSettings.AUTO_LOCK_DISABLED) return;
        handler.postDelayed(inactivityLock, Math.max(1L, timeout));
    }

    @Override
    public void onUserInteraction() {
        super.onUserInteraction();
        if (unlocked && screen != SCREEN_LOCK) scheduleInactivityLock();
    }

    @Override
    protected void onPause() {
        if (adminSite != null) adminSite.onPause();
        handler.removeCallbacks(inactivityLock);
        handler.removeCallbacks(androidUpdateCheckLoop);
        if (unlocked && appSettings != null && appSettings.hasPin()) {
            appSettings.setBackgroundAt(System.currentTimeMillis());
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (adminSite != null) adminSite.onResume();
        if (unlocked && appSettings != null && appSettings.hasPin()) {
            long backgroundAt = appSettings.getBackgroundAt();
            long timeout = appSettings.getAutoLockMillis();
            long awayFor = System.currentTimeMillis() - backgroundAt;
            if (backgroundAt > 0L && timeout != AppSettings.AUTO_LOCK_DISABLED
                && (awayFor < 0L || awayFor >= timeout)) {
                lockApp();
            } else {
                appSettings.setBackgroundAt(0L);
                scheduleInactivityLock();
            }
        }
        if (unlocked) {
            if (androidUpdateManager != null) androidUpdateManager.onResume();
            if (screen == SCREEN_WEB) checkForAndroidUpdate();
        }
    }

    @Override
    public void onBackPressed() {
        if (screen == SCREEN_SETTINGS) {
            showWebScreen(true);
            return;
        }
        if (screen == SCREEN_LOCK) {
            super.onBackPressed();
            return;
        }
        if (adminSite != null && adminSite.canGoBack()) {
            adminSite.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        if (adminSite != null) adminSite.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(inactivityLock);
        handler.removeCallbacks(androidUpdateCheckLoop);
        if (adminSite != null) adminSite.destroy();
        if (androidUpdateManager != null) androidUpdateManager.close();
        super.onDestroy();
    }

    private void checkForAndroidUpdate() {
        if (!unlocked || screen != SCREEN_WEB || androidUpdateManager == null) return;
        androidUpdateManager.checkForUpdate();
        handler.removeCallbacks(androidUpdateCheckLoop);
        handler.postDelayed(androidUpdateCheckLoop, 5 * 60 * 1000L);
    }

    private void showAndroidUpdatePrompt(AndroidUpdateManager.Release release) {
        if (!unlocked || screen != SCREEN_WEB || isFinishing()) return;
        String message = "Доступна версия " + release.versionName + ".";
        if (release.releaseNotes != null && !release.releaseNotes.trim().isEmpty()) {
            message += "\n\n" + release.releaseNotes.trim();
        }
        message += "\n\nAndroid попросит подтвердить установку.";
        new android.app.AlertDialog.Builder(this)
            .setTitle("Обновление приложения")
            .setMessage(message)
            .setNegativeButton("Позже", (dialog, which) -> dialog.dismiss())
            .setPositiveButton("Скачать", (dialog, which) -> {
                if (androidUpdateManager != null) androidUpdateManager.downloadAndInstall(release);
            })
            .show();
    }

    private String secondsText(long millis) {
        return Math.max(1L, (millis + 999L) / 1000L) + " сек.";
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
