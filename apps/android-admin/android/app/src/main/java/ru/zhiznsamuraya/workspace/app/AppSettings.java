package ru.zhiznsamuraya.workspace.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.MessageDigest;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;

final class AppSettings {
    static final long AUTO_LOCK_DISABLED = -1L;
    private static final String PREFS_NAME = "samurai_mobile_preferences";
    private static final String KEY_PIN_SIGNATURE = "pin_signature";
    private static final String KEY_BIOMETRIC_ENABLED = "biometric_enabled";
    private static final String KEY_AUTO_LOCK_MILLIS = "auto_lock_millis";
    private static final String KEY_THEME = "theme";
    private static final String KEY_REMINDER_SOUND = "reminder_sound";
    private static final String KEY_DONE_SOUND = "done_sound";
    private static final String KEY_QUIET_HOURS = "quiet_hours";
    private static final String KEY_TASK_REMINDERS = "task_reminders";
    private static final String KEY_SYNC_ALERTS = "sync_alerts";
    private static final String KEY_NEW_TASK_ALERTS = "new_task_alerts";
    private static final String KEY_DEADLINE_CHANGE_ALERTS = "deadline_change_alerts";
    private static final String KEY_APPROVAL_ALERTS = "approval_alerts";
    private static final String KEY_REMINDER_HOUR = "reminder_hour";
    private static final String KEY_BACKGROUND_AT = "background_at";
    private static final String KEY_PIN_FAILURES = "pin_failures";
    private static final String KEY_PIN_LOCKOUT_UNTIL = "pin_lockout_until";
    private static final String KEY_PIN_LOCKOUT_LEVEL = "pin_lockout_level";
    private static final String KEYSTORE_ALIAS = "samurai_workspace_pin_hmac";
    private static final int MAX_FAILED_ATTEMPTS = 5;

    private final SharedPreferences preferences;

    AppSettings(Context context) {
        preferences = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    boolean hasPin() {
        return preferences.contains(KEY_PIN_SIGNATURE);
    }

    void savePin(String pin) {
        validatePin(pin);
        try {
            String signature = Base64.encodeToString(pinSignature(pin), Base64.NO_WRAP);
            boolean saved = preferences.edit()
                .putString(KEY_PIN_SIGNATURE, signature)
                .remove(KEY_PIN_FAILURES)
                .remove(KEY_PIN_LOCKOUT_UNTIL)
                .remove(KEY_PIN_LOCKOUT_LEVEL)
                .commit();
            if (!saved) throw new IllegalStateException("Could not save PIN verification data");
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Could not protect PIN verification data", exception);
        }
    }

    boolean verifyPin(String pin) {
        if (!hasPin() || pin == null) return false;
        String stored = preferences.getString(KEY_PIN_SIGNATURE, null);
        if (stored == null) return false;
        try {
            byte[] expected = Base64.decode(stored, Base64.NO_WRAP);
            byte[] actual = pinSignature(pin);
            return MessageDigest.isEqual(expected, actual);
        } catch (GeneralSecurityException | IllegalArgumentException exception) {
            throw new IllegalStateException("Could not verify PIN", exception);
        }
    }

    void clearPin() {
        boolean cleared = preferences.edit()
            .remove(KEY_PIN_SIGNATURE)
            .remove(KEY_PIN_FAILURES)
            .remove(KEY_PIN_LOCKOUT_UNTIL)
            .remove(KEY_PIN_LOCKOUT_LEVEL)
            .putBoolean(KEY_BIOMETRIC_ENABLED, false)
            .commit();
        if (!cleared) throw new IllegalStateException("Could not clear PIN settings");
        try {
            KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
            keyStore.load(null);
            if (keyStore.containsAlias(KEYSTORE_ALIAS)) keyStore.deleteEntry(KEYSTORE_ALIAS);
        } catch (Exception ignored) {
            // Without the stored verifier, a leftover keystore key cannot unlock the app.
        }
    }

    private static void validatePin(String pin) {
        if (pin == null || !pin.matches("[0-9]{4,8}")) {
            throw new IllegalArgumentException("PIN must contain 4 to 8 digits");
        }
    }

    private byte[] pinSignature(String pin) throws GeneralSecurityException {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        try {
            keyStore.load(null);
        } catch (Exception exception) {
            throw new GeneralSecurityException("Could not open Android Keystore", exception);
        }
        SecretKey secretKey;
        try {
            secretKey = (SecretKey) keyStore.getKey(KEYSTORE_ALIAS, null);
        } catch (Exception exception) {
            throw new GeneralSecurityException("Could not load PIN protection key", exception);
        }
        if (secretKey == null) {
            KeyGenerator generator = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_HMAC_SHA256,
                "AndroidKeyStore"
            );
            generator.init(new KeyGenParameterSpec.Builder(
                KEYSTORE_ALIAS,
                KeyProperties.PURPOSE_SIGN
            ).setDigests(KeyProperties.DIGEST_SHA256).build());
            secretKey = generator.generateKey();
        }
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(secretKey);
        return mac.doFinal(pin.getBytes(StandardCharsets.UTF_8));
    }

    boolean hasBiometricPreference() {
        return preferences.contains(KEY_BIOMETRIC_ENABLED);
    }

    boolean isBiometricEnabled() {
        return preferences.getBoolean(KEY_BIOMETRIC_ENABLED, false);
    }

    void setBiometricEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_BIOMETRIC_ENABLED, enabled).apply();
    }

    long getAutoLockMillis() {
        return preferences.getLong(KEY_AUTO_LOCK_MILLIS, 60_000L);
    }

    void setAutoLockMillis(long value) {
        preferences.edit().putLong(KEY_AUTO_LOCK_MILLIS, value).apply();
    }

    String getThemeId() {
        return preferences.getString(KEY_THEME, ThemePalette.NIGHT_DOJO);
    }

    void setThemeId(String value) {
        for (String id : ThemePalette.ids()) {
            if (id.equals(value)) {
                preferences.edit().putString(KEY_THEME, value).apply();
                return;
            }
        }
        throw new IllegalArgumentException("Unknown theme");
    }

    boolean isReminderSoundEnabled() {
        return preferences.getBoolean(KEY_REMINDER_SOUND, true);
    }

    void setReminderSoundEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_REMINDER_SOUND, enabled).apply();
    }

    boolean isDoneSoundEnabled() {
        return preferences.getBoolean(KEY_DONE_SOUND, true);
    }

    void setDoneSoundEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_DONE_SOUND, enabled).apply();
    }

    boolean isQuietHoursEnabled() {
        return preferences.getBoolean(KEY_QUIET_HOURS, true);
    }

    void setQuietHoursEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_QUIET_HOURS, enabled).apply();
    }

    boolean areTaskRemindersEnabled() {
        return preferences.getBoolean(KEY_TASK_REMINDERS, false);
    }

    void setTaskRemindersEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_TASK_REMINDERS, enabled).apply();
    }

    boolean areSyncAlertsEnabled() {
        return preferences.getBoolean(KEY_SYNC_ALERTS, true);
    }

    void setSyncAlertsEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_SYNC_ALERTS, enabled).apply();
    }

    boolean areNewTaskAlertsEnabled() {
        return preferences.getBoolean(KEY_NEW_TASK_ALERTS, false);
    }

    void setNewTaskAlertsEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_NEW_TASK_ALERTS, enabled).apply();
    }

    boolean areDeadlineChangeAlertsEnabled() {
        return preferences.getBoolean(KEY_DEADLINE_CHANGE_ALERTS, false);
    }

    void setDeadlineChangeAlertsEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_DEADLINE_CHANGE_ALERTS, enabled).apply();
    }

    boolean areApprovalAlertsEnabled() {
        return preferences.getBoolean(KEY_APPROVAL_ALERTS, false);
    }

    void setApprovalAlertsEnabled(boolean enabled) {
        preferences.edit().putBoolean(KEY_APPROVAL_ALERTS, enabled).apply();
    }

    int getReminderHour() {
        return preferences.getInt(KEY_REMINDER_HOUR, 9);
    }

    void setReminderHour(int hour) {
        if (hour < 7 || hour > 21) throw new IllegalArgumentException("Reminder hour must be between 07:00 and 21:00");
        preferences.edit().putInt(KEY_REMINDER_HOUR, hour).apply();
    }

    long getBackgroundAt() {
        return preferences.getLong(KEY_BACKGROUND_AT, 0L);
    }

    void setBackgroundAt(long value) {
        preferences.edit().putLong(KEY_BACKGROUND_AT, value).apply();
    }

    long getPinLockoutRemainingMillis(long now) {
        return Math.max(0L, preferences.getLong(KEY_PIN_LOCKOUT_UNTIL, 0L) - now);
    }

    long recordFailedPinAttempt(long now) {
        if (getPinLockoutRemainingMillis(now) > 0L) {
            return getPinLockoutRemainingMillis(now);
        }
        int failures = preferences.getInt(KEY_PIN_FAILURES, 0) + 1;
        SharedPreferences.Editor editor = preferences.edit();
        if (failures < MAX_FAILED_ATTEMPTS) {
            editor.putInt(KEY_PIN_FAILURES, failures).apply();
            return 0L;
        }
        int level = preferences.getInt(KEY_PIN_LOCKOUT_LEVEL, 0);
        long delay = Math.min(15 * 60_000L, 30_000L << Math.min(level, 5));
        editor.putInt(KEY_PIN_FAILURES, 0)
            .putInt(KEY_PIN_LOCKOUT_LEVEL, level + 1)
            .putLong(KEY_PIN_LOCKOUT_UNTIL, now + delay)
            .apply();
        return delay;
    }

    void clearPinFailureCount() {
        preferences.edit()
            .remove(KEY_PIN_FAILURES)
            .remove(KEY_PIN_LOCKOUT_UNTIL)
            .remove(KEY_PIN_LOCKOUT_LEVEL)
            .apply();
    }
}
