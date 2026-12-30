package ru.zhiznsamuraya.workspace.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.fragment.app.FragmentActivity;
import java.util.concurrent.Executor;

final class BiometricAccess {
    interface Listener {
        void onEnabled();
        void onUnlocked();
        void onUnlockMessage(String message);
        void onEnrollmentRequired();
    }

    private static final int PURPOSE_NONE = 0;
    private static final int PURPOSE_UNLOCK = 1;
    private static final int PURPOSE_ENABLE = 2;

    private final FragmentActivity activity;
    private final Listener listener;
    private final BiometricPrompt prompt;
    private int purpose = PURPOSE_NONE;

    BiometricAccess(FragmentActivity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        Handler handler = new Handler(Looper.getMainLooper());
        Executor mainExecutor = command -> handler.post(command);
        prompt = new BiometricPrompt(activity, mainExecutor, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                int completedPurpose = purpose;
                purpose = PURPOSE_NONE;
                if (completedPurpose == PURPOSE_ENABLE) listener.onEnabled();
                else if (completedPurpose == PURPOSE_UNLOCK) listener.onUnlocked();
            }

            @Override
            public void onAuthenticationFailed() {
                if (purpose == PURPOSE_UNLOCK) {
                    listener.onUnlockMessage("Не удалось распознать биометрию. Можно ввести PIN-код.");
                }
            }

            @Override
            public void onAuthenticationError(int errorCode, CharSequence message) {
                int completedPurpose = purpose;
                purpose = PURPOSE_NONE;
                if (completedPurpose == PURPOSE_UNLOCK) {
                    listener.onUnlockMessage("Введите PIN-код или попробуйте биометрию ещё раз.");
                } else if (completedPurpose == PURPOSE_ENABLE
                    && errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON
                    && errorCode != BiometricPrompt.ERROR_USER_CANCELED) {
                    Toast.makeText(activity, "Биометрия не включена", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    boolean isAvailable() {
        return BiometricManager.from(activity).canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        ) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    void authenticateForUnlock() {
        if (!isAvailable()) {
            listener.onUnlockMessage("Биометрия недоступна. Введите PIN-код.");
            return;
        }
        authenticate(PURPOSE_UNLOCK);
    }

    void authenticateForEnable() {
        if (!isAvailable()) {
            listener.onEnrollmentRequired();
            showEnrollmentHelp();
            return;
        }
        authenticate(PURPOSE_ENABLE);
    }

    private void authenticate(int requestedPurpose) {
        purpose = requestedPurpose;
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(requestedPurpose == PURPOSE_ENABLE ? "Включить биометрию" : "Разблокировать приложение")
            .setSubtitle(requestedPurpose == PURPOSE_ENABLE
                ? "Подтвердите личность системной биометрией"
                : "Подтвердите личность или введите PIN-код")
            .setNegativeButtonText("Отмена")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
            .build();
        prompt.authenticate(info);
    }

    private void showEnrollmentHelp() {
        new android.app.AlertDialog.Builder(activity)
            .setTitle("Биометрия пока недоступна")
            .setMessage("Для включения нужна зарегистрированная биометрия и поддерживаемый датчик на устройстве. "
                + "Сначала добавьте отпечаток пальца или распознавание лица в настройках Android.")
            .setNegativeButton("Понятно", null)
            .setPositiveButton("Настройки Android", (dialog, which) -> openBiometricSettings())
            .show();
    }

    private void openBiometricSettings() {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 30) {
            intent = new Intent(Settings.ACTION_BIOMETRIC_ENROLL);
            intent.putExtra(
                Settings.EXTRA_BIOMETRIC_AUTHENTICATORS_ALLOWED,
                BiometricManager.Authenticators.BIOMETRIC_WEAK
            );
        } else {
            intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
        }
        try {
            activity.startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(activity, "Не удалось открыть настройки Android", Toast.LENGTH_SHORT).show();
        }
    }
}
