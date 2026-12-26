package com.example.webviewapp;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;

/** Stores a device-local PIN verifier and lockout state. The HMAC key never leaves Android Keystore. */
final class AppLockStore {
    private static final String PREFERENCES = "samurai_app_lock_v1";
    private static final String KEY_ALIAS = "samurai_app_lock_hmac_v1";
    private static final String KEY_PIN_SALT = "pin_salt";
    private static final String KEY_PIN_VERIFIER = "pin_verifier";
    private static final String KEY_BIOMETRIC_ENABLED = "biometric_enabled";
    private static final String KEY_FAILED_ATTEMPTS = "failed_attempts";
    private static final String KEY_LOCKOUT_UNTIL = "lockout_until";
    private static final int PIN_LENGTH = 6;
    private static final long FIRST_LOCKOUT_MS = 30_000L;
    private static final long MAX_LOCKOUT_MS = 15 * 60_000L;
    private static final byte[] VERSION = "life-samurai-app-lock-v1".getBytes(StandardCharsets.UTF_8);

    private final SharedPreferences preferences;

    AppLockStore(Context context) {
        preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    boolean hasPin() {
        return preferences.contains(KEY_PIN_SALT) && preferences.contains(KEY_PIN_VERIFIER);
    }

    boolean isBiometricEnabled() {
        return preferences.getBoolean(KEY_BIOMETRIC_ENABLED, false);
    }

    void setBiometricEnabled(boolean enabled) {
        if (!preferences.edit().putBoolean(KEY_BIOMETRIC_ENABLED, enabled).commit()) {
            throw new IllegalStateException("Could not save the biometric setting.");
        }
    }

    synchronized void setPin(String pin) throws Exception {
        if (pin == null || !pin.matches("\\d{" + PIN_LENGTH + "}")) {
            throw new IllegalArgumentException("PIN must contain exactly six digits.");
        }

        byte[] salt = new byte[32];
        new SecureRandom().nextBytes(salt);
        byte[] verifier = createVerifier(pin, salt);
        boolean saved = preferences.edit()
            .putString(KEY_PIN_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString(KEY_PIN_VERIFIER, Base64.encodeToString(verifier, Base64.NO_WRAP))
            .putBoolean(KEY_BIOMETRIC_ENABLED, false)
            .putInt(KEY_FAILED_ATTEMPTS, 0)
            .remove(KEY_LOCKOUT_UNTIL)
            .commit();
        Arrays.fill(verifier, (byte) 0);
        if (!saved) throw new IllegalStateException("Could not save the app PIN.");
    }

    synchronized boolean verifyPin(String pin) throws Exception {
        if (!hasPin() || getLockoutRemainingMs() > 0) return false;

        byte[] salt = Base64.decode(preferences.getString(KEY_PIN_SALT, ""), Base64.NO_WRAP);
        byte[] expected = Base64.decode(preferences.getString(KEY_PIN_VERIFIER, ""), Base64.NO_WRAP);
        byte[] actual = createVerifier(pin == null ? "" : pin, salt);
        boolean valid = MessageDigest.isEqual(expected, actual);
        Arrays.fill(actual, (byte) 0);
        Arrays.fill(expected, (byte) 0);

        if (valid) {
            if (!preferences.edit().putInt(KEY_FAILED_ATTEMPTS, 0).remove(KEY_LOCKOUT_UNTIL).commit()) {
                throw new IllegalStateException("Could not reset the PIN attempt counter.");
            }
            return true;
        }

        int failures = preferences.getInt(KEY_FAILED_ATTEMPTS, 0) + 1;
        SharedPreferences.Editor editor = preferences.edit().putInt(KEY_FAILED_ATTEMPTS, failures);
        if (failures % 5 == 0) {
            int level = Math.min(5, failures / 5 - 1);
            long duration = Math.min(MAX_LOCKOUT_MS, FIRST_LOCKOUT_MS << level);
            editor.putLong(KEY_LOCKOUT_UNTIL, System.currentTimeMillis() + duration);
        }
        if (!editor.commit()) throw new IllegalStateException("Could not save the PIN attempt counter.");
        return false;
    }

    long getLockoutRemainingMs() {
        return Math.max(0L, preferences.getLong(KEY_LOCKOUT_UNTIL, 0L) - System.currentTimeMillis());
    }

    synchronized void clear() throws Exception {
        if (!preferences.edit().clear().commit()) {
            throw new IllegalStateException("Could not clear the app lock settings.");
        }
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) keyStore.deleteEntry(KEY_ALIAS);
    }

    private byte[] createVerifier(String pin, byte[] salt) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(getOrCreateKey());
        mac.update(VERSION);
        mac.update(salt);
        return mac.doFinal(pin.getBytes(StandardCharsets.US_ASCII));
    }

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        }

        KeyGenerator generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_HMAC_SHA256,
            "AndroidKeyStore"
        );
        generator.init(new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_SIGN
        ).setDigests(KeyProperties.DIGEST_SHA256).build());
        return generator.generateKey();
    }
}
