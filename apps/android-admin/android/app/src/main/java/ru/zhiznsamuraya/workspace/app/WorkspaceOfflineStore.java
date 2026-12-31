package ru.zhiznsamuraya.workspace.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Encrypted private cache, autosaved form drafts and a crash-safe mutation outbox. */
final class WorkspaceOfflineStore {
    private static final String PREFS = "samurai_workspace_offline";
    private static final String VALUE = "encrypted_workspace_document";
    private static final String KEY_ALIAS = "samurai_workspace_offline_aes";
    private static final int MAX_PLAINTEXT_BYTES = 680 * 1024;
    private final SharedPreferences preferences;

    WorkspaceOfflineStore(Context context) {
        preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    synchronized JSONObject cached(String path) {
        JSONObject entry = object(readDocument().optJSONObject("cache"), path);
        JSONObject data = entry.optJSONObject("data");
        if (data == null) return null;
        try {
            JSONObject result = new JSONObject(data.toString());
            result.put("_offline", true);
            result.put("_cachedAt", entry.optString("savedAt", ""));
            return result;
        } catch (JSONException ignored) {
            return null;
        }
    }

    synchronized boolean hasCache(String path) {
        return object(readDocument().optJSONObject("cache"), path).optJSONObject("data") != null;
    }

    synchronized JSONArray recentClientIds() {
        JSONArray source = readDocument().optJSONArray("recentClientIds");
        JSONArray copy = new JSONArray();
        if (source == null) return copy;
        for (int i = 0; i < source.length(); i++) {
            String id = source.optString(i, "").trim();
            if (!id.isEmpty()) copy.put(id);
        }
        return copy;
    }

    synchronized void markClientOpened(String clientId) {
        if (clientId == null || clientId.trim().isEmpty()) return;
        String normalizedId = clientId.trim();
        JSONArray recent = recentClientIds();
        JSONArray updated = new JSONArray();
        updated.put(normalizedId);
        for (int i = 0; i < recent.length() && updated.length() < 8; i++) {
            String id = recent.optString(i, "");
            if (!normalizedId.equals(id)) updated.put(id);
        }
        JSONObject document = readDocument();
        try {
            document.put("recentClientIds", updated);
            writeDocument(document);
        } catch (Exception exception) {
            throw new IllegalStateException("Не удалось сохранить список недавно открытых заявок.", exception);
        }
    }

    synchronized void cache(String path, JSONObject data) {
        if (path == null || data == null || data.optBoolean("_offline")) return;
        JSONObject document = readDocument();
        JSONObject cache = document.optJSONObject("cache");
        if (cache == null) cache = new JSONObject();
        JSONObject entry = new JSONObject();
        try {
            entry.put("savedAt", System.currentTimeMillis());
            entry.put("data", new JSONObject(data.toString()));
            cache.put(path, entry);
            document.put("cache", cache);
            if (document.toString().getBytes(StandardCharsets.UTF_8).length > MAX_PLAINTEXT_BYTES) {
                JSONArray keys = new JSONArray();
                java.util.Iterator<String> names = cache.keys();
                while (names.hasNext()) {
                    String key = names.next();
                    if (!path.equals(key) && !"/api/workspace".equals(key)) keys.put(key);
                }
                for (int i = 0; i < keys.length(); i++) cache.remove(keys.optString(i));
                document.put("cache", cache);
            }
            if (document.toString().getBytes(StandardCharsets.UTF_8).length <= MAX_PLAINTEXT_BYTES) writeDocument(document);
        } catch (Exception ignored) {
            // A cache write must never turn a successful server response into a failed action.
        }
    }

    synchronized JSONObject draft(String key) {
        return object(readDocument().optJSONObject("drafts"), key).optJSONObject("values");
    }

    synchronized boolean hasDraft(String key) {
        return object(readDocument().optJSONObject("drafts"), key).optJSONObject("values") != null;
    }

    synchronized void saveDraft(String key, JSONObject values) {
        if (key == null || key.trim().isEmpty() || values == null) return;
        JSONObject document = readDocument();
        JSONObject drafts = document.optJSONObject("drafts");
        if (drafts == null) drafts = new JSONObject();
        JSONObject entry = new JSONObject();
        try {
            entry.put("savedAt", System.currentTimeMillis());
            entry.put("values", new JSONObject(values.toString()));
            drafts.put(key, entry);
            document.put("drafts", drafts);
            writeDocument(document);
        } catch (Exception exception) {
            throw new IllegalStateException("Не удалось безопасно сохранить черновик.", exception);
        }
    }

    synchronized void clearDraft(String key) {
        if (key == null) return;
        JSONObject document = readDocument();
        JSONObject drafts = document.optJSONObject("drafts");
        if (drafts != null && drafts.has(key)) {
            drafts.remove(key);
            document.remove("drafts");
            try {
                document.put("drafts", drafts);
                writeDocument(document);
            } catch (Exception exception) {
                throw new IllegalStateException("Не удалось удалить сохранённый черновик.", exception);
            }
        }
    }

    synchronized int draftCount() {
        JSONObject drafts = readDocument().optJSONObject("drafts");
        return drafts == null ? 0 : drafts.length();
    }

    synchronized JSONObject enqueue(String method, String path, JSONObject body, String state) {
        JSONObject document = readDocument();
        JSONArray pending = document.optJSONArray("pending");
        if (pending == null) pending = new JSONArray();
        if (pending.length() >= 100) throw new IllegalStateException("Очередь синхронизации заполнена. Сначала разберите сохранённые изменения.");
        JSONObject item = new JSONObject();
        try {
            item.put("id", UUID.randomUUID().toString());
            item.put("method", method);
            item.put("path", path);
            item.put("body", body == null ? JSONObject.NULL : new JSONObject(body.toString()));
            item.put("state", state);
            item.put("createdAt", System.currentTimeMillis());
            item.put("message", "");
            pending.put(item);
            document.put("pending", pending);
            writeDocument(document);
            return new JSONObject(item.toString());
        } catch (Exception exception) {
            throw new IllegalStateException("Не удалось безопасно сохранить изменение для синхронизации.", exception);
        }
    }

    synchronized JSONArray pending() {
        JSONObject document = readDocument();
        JSONArray source = document.optJSONArray("pending");
        JSONArray copy = new JSONArray();
        boolean normalized = false;
        if (source == null) return copy;
        for (int i = 0; i < source.length(); i++) {
            JSONObject item = source.optJSONObject(i);
            if (item == null) continue;
            try {
                if ("SENDING".equals(item.optString("state"))) {
                    item.put("state", "UNCERTAIN");
                    item.put("message", "Приложение было закрыто во время отправки; сначала проверьте сайт.");
                    normalized = true;
                }
                copy.put(new JSONObject(item.toString()));
            } catch (JSONException ignored) { }
        }
        if (normalized) {
            try {
                document.put("pending", source);
                writeDocument(document);
            } catch (Exception exception) {
                throw new IllegalStateException("Не удалось проверить очередь после перезапуска.", exception);
            }
        }
        return copy;
    }

    synchronized int queuedCount() {
        JSONArray items = pending();
        int count = 0;
        for (int i = 0; i < items.length(); i++) if ("QUEUED".equals(items.optJSONObject(i).optString("state"))) count++;
        return count;
    }

    synchronized void updatePending(String id, String state, String message) {
        mutatePending(id, state, message, false);
    }

    synchronized void removePending(String id) {
        mutatePending(id, null, null, true);
    }

    synchronized void linkPendingDraft(String id, String draftKey) {
        if (id == null || draftKey == null || draftKey.trim().isEmpty()) return;
        JSONObject document = readDocument();
        JSONArray pending = document.optJSONArray("pending");
        if (pending == null) return;
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item != null && id.equals(item.optString("id"))) {
                try {
                    item.put("draftKey", draftKey);
                    document.put("pending", pending);
                    writeDocument(document);
                } catch (Exception exception) {
                    throw new IllegalStateException("Не удалось связать черновик с изменением.", exception);
                }
                return;
            }
        }
    }

    synchronized void completePending(String id) {
        String draftKey = null;
        JSONArray items = pending();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && id.equals(item.optString("id"))) {
                draftKey = item.optString("draftKey", null);
                break;
            }
        }
        removePending(id);
        if (draftKey != null && !draftKey.isEmpty()) clearDraft(draftKey);
    }

    synchronized void clearSensitiveData() {
        if (!preferences.edit().remove(VALUE).commit()) throw new IllegalStateException("Не удалось очистить локальные данные рабочей зоны.");
    }

    private void mutatePending(String id, String state, String message, boolean remove) {
        JSONObject document = readDocument();
        JSONArray source = document.optJSONArray("pending");
        JSONArray updated = new JSONArray();
        if (source != null) {
            for (int i = 0; i < source.length(); i++) {
                JSONObject item = source.optJSONObject(i);
                if (item == null) continue;
                if (id.equals(item.optString("id"))) {
                    if (remove) continue;
                    try {
                        item.put("state", state);
                        item.put("message", message == null ? "" : message);
                    } catch (JSONException ignored) { }
                }
                updated.put(item);
            }
        }
        try {
            document.put("pending", updated);
            writeDocument(document);
        } catch (Exception exception) {
            throw new IllegalStateException("Не удалось обновить очередь синхронизации.", exception);
        }
    }

    private JSONObject readDocument() {
        String encoded = preferences.getString(VALUE, null);
        if (encoded == null) return new JSONObject();
        try {
            byte[] combined = Base64.decode(encoded, Base64.NO_WRAP);
            if (combined.length < 29) throw new IllegalStateException("Invalid encrypted data");
            byte[] iv = new byte[12];
            byte[] encrypted = new byte[combined.length - iv.length];
            System.arraycopy(combined, 0, iv, 0, iv.length);
            System.arraycopy(combined, iv.length, encrypted, 0, encrypted.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), new GCMParameterSpec(128, iv));
            return new JSONObject(new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8));
        } catch (Exception exception) {
            preferences.edit().remove(VALUE).commit();
            return new JSONObject();
        }
    }

    private void writeDocument(JSONObject document) throws Exception {
        byte[] plain = document.toString().getBytes(StandardCharsets.UTF_8);
        if (plain.length > MAX_PLAINTEXT_BYTES) throw new IllegalStateException("Локальная очередь или черновики превысили допустимый размер.");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secretKey());
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(plain);
        byte[] combined = new byte[iv.length + encrypted.length];
        System.arraycopy(iv, 0, combined, 0, iv.length);
        System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);
        if (!preferences.edit().putString(VALUE, Base64.encodeToString(combined, Base64.NO_WRAP)).commit()) {
            throw new IllegalStateException("Не удалось сохранить защищённые локальные данные.");
        }
    }

    private SecretKey secretKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    private static JSONObject object(JSONObject source, String key) {
        JSONObject value = source == null ? null : source.optJSONObject(key);
        return value == null ? new JSONObject() : value;
    }
}
