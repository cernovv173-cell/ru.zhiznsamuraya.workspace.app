package ru.zhiznsamuraya.workspace.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/** Same-origin HTTPS client for the site's existing admin API. */
final class AdminApiClient {
    static class ApiException extends Exception {
        final int statusCode;
        ApiException(int statusCode, String message) {
            super(message);
            this.statusCode = statusCode;
        }
    }

    static final class QueuedMutationException extends Exception {
        final String mutationId;
        QueuedMutationException(String mutationId) {
            super("Нет подтверждённого соединения. Изменение сохранено на устройстве и ещё не отправлялось.");
            this.mutationId = mutationId;
        }
    }

    static final class UncertainMutationException extends Exception {
        final String mutationId;
        UncertainMutationException(String mutationId, Throwable cause) {
            super("Не удалось получить подтверждение сервера. Он мог сохранить изменение; проверьте данные на сайте перед повтором.", cause);
            this.mutationId = mutationId;
        }
    }

    static final class UncertainUploadException extends Exception {
        UncertainUploadException(Throwable cause) {
            super("Не удалось подтвердить загрузку. Проверьте файлы проекта на сайте перед повторной отправкой.", cause);
        }
    }

    private final Context context;
    private final AdminSessionStore sessionStore;
    private final WorkspaceOfflineStore offlineStore;
    private final String origin;
    private volatile String currentCookie;

    AdminApiClient(Context context, AdminSessionStore sessionStore, WorkspaceOfflineStore offlineStore) throws Exception {
        this.context = context.getApplicationContext();
        this.sessionStore = sessionStore;
        this.offlineStore = offlineStore;
        String raw;
        try (InputStream stream = context.getAssets().open("mobile.json")) {
            raw = new String(readAll(stream), StandardCharsets.UTF_8);
        }
        JSONObject config = new JSONObject(raw);
        URI configured = URI.create(config.getString("url"));
        if (!"https".equalsIgnoreCase(configured.getScheme())
            || configured.getHost() == null
            || configured.getUserInfo() != null) {
            throw new IllegalArgumentException("The admin endpoint must use HTTPS without embedded credentials.");
        }
        int port = configured.getPort();
        origin = "https://" + configured.getHost() + (port < 0 || port == 443 ? "" : ":" + port);
        currentCookie = sessionStore.cookie();
    }

    JSONObject get(String path) throws Exception { return request("GET", path, null, null, false); }
    JSONObject post(String path, JSONObject body) throws Exception { return request("POST", path, body, null, false); }
    JSONObject postImmediate(String path, JSONObject body) throws Exception {
        return request("POST", path, body, null, false, false);
    }
    String siteUrlForPath(String path) {
        if (path == null || !path.startsWith("/") || path.startsWith("//")
            || path.contains("?") || path.contains("#")) {
            throw new IllegalArgumentException("Invalid public site path");
        }
        return origin + path;
    }
    JSONObject put(String path, JSONObject body) throws Exception { return request("PUT", path, body, null, false); }
    JSONObject patch(String path, JSONObject body) throws Exception { return request("PATCH", path, body, null, false); }
    JSONObject delete(String path) throws Exception { return request("DELETE", path, null, null, false); }

    JSONObject uploadProjectFile(String projectId, Uri uri, String fileName, String contentType,
                                  String caption, String contextType, String contextId) throws Exception {
        if (!hasValidatedInternet()) throw new IOException("Нет подтверждённого интернет-соединения.");
        String path = "/api/workspace/projects/" + projectId + "/files";
        validatePath(path);
        byte[] payload;
        try (InputStream stream = context.getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IOException("Не удалось открыть выбранный файл.");
            payload = readLimited(stream, 10 * 1024 * 1024);
        }
        if (payload.length == 0) throw new IOException("Файл пустой.");
        HttpURLConnection connection = null;
        boolean requestMayHaveReachedServer = false;
        try {
            connection = (HttpURLConnection) new URL(origin + path).openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(35_000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(payload.length);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Content-Type", "application/octet-stream");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (currentCookie != null && !currentCookie.isEmpty()) connection.setRequestProperty("Cookie", currentCookie);
            connection.setRequestProperty("X-Project-File-Name", Uri.encode(fileName));
            connection.setRequestProperty("X-Project-File-Content-Type", contentType);
            connection.setRequestProperty("X-Project-File-Caption", Uri.encode(caption == null ? "" : caption));
            connection.setRequestProperty("X-Project-File-Context-Type", contextType);
            if (contextId != null && !contextId.isEmpty()) connection.setRequestProperty("X-Project-File-Context-Id", contextId);
            connection.setRequestProperty("X-Project-Upload-Id", UUID.randomUUID().toString());
            requestMayHaveReachedServer = true;
            try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            int status = connection.getResponseCode();
            captureCookie(connection);
            InputStream responseStream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String text = responseStream == null ? "" : new String(readAll(responseStream), StandardCharsets.UTF_8);
            JSONObject response = text.trim().isEmpty() ? new JSONObject() : new JSONObject(text);
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED) clearSession();
            if (status >= 500) throw new UncertainUploadException(new ApiException(status, errorText(response, status)));
            if (status < 200 || status >= 300) throw new ApiException(status, errorText(response, status));
            return response;
        } catch (UncertainUploadException | ApiException exception) {
            throw exception;
        } catch (Exception exception) {
            if (requestMayHaveReachedServer) throw new UncertainUploadException(exception);
            throw exception;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    byte[] downloadProjectFile(String projectId, String fileId) throws Exception {
        String path = "/api/workspace/projects/" + projectId + "/files/" + fileId + "/download";
        validatePath(path);
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(origin + path).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(35_000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "*/*");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (currentCookie != null && !currentCookie.isEmpty()) connection.setRequestProperty("Cookie", currentCookie);
            int status = connection.getResponseCode();
            captureCookie(connection);
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED) clearSession();
            if (status < 200 || status >= 300) {
                InputStream error = connection.getErrorStream();
                JSONObject response = error == null ? new JSONObject() : new JSONObject(new String(readAll(error), StandardCharsets.UTF_8));
                throw new ApiException(status, errorText(response, status));
            }
            try (InputStream stream = connection.getInputStream()) { return readLimited(stream, 10 * 1024 * 1024); }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    JSONObject cachedWorkspace() { return offlineStore.cached("/api/workspace"); }
    boolean hasCachedWorkspace() { return offlineStore.hasCache("/api/workspace"); }
    JSONArray pendingMutations() { return offlineStore.pending(); }
    int queuedMutationCount() { return offlineStore.queuedCount(); }
    int draftCount() { return offlineStore.draftCount(); }
    WorkspaceOfflineStore offlineStore() { return offlineStore; }

    int flushQueuedMutations() {
        if (!hasValidatedInternet()) return 0;
        int delivered = 0;
        JSONArray pending = offlineStore.pending();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item == null || !"QUEUED".equals(item.optString("state"))) continue;
            JSONObject body = item.optJSONObject("body");
            try {
                request(item.optString("method"), item.optString("path"), body,
                    item.optString("id"), true);
                delivered++;
            } catch (Exception ignored) {
                // Failed or ambiguous entries remain visible in the Sync screen; never resend them blindly.
                break;
            }
        }
        return delivered;
    }

    void retryQueuedMutation(String id) throws Exception {
        JSONObject item = findPending(id);
        if (item == null) throw new IllegalStateException("Это изменение уже удалено из очереди.");
        if (!"QUEUED".equals(item.optString("state"))) {
            throw new IllegalStateException("Этот запрос мог попасть на сервер. Сначала проверьте сайт; автоматический повтор небезопасен.");
        }
        JSONObject body = item.optJSONObject("body");
        request(item.optString("method"), item.optString("path"), body, id, true);
    }

    void dismissPendingMutation(String id) { offlineStore.removePending(id); }
    void linkPendingDraft(String id, String draftKey) { offlineStore.linkPendingDraft(id, draftKey); }

    boolean hasValidatedInternet() {
        try {
            ConnectivityManager manager = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) return false;
            Network network = manager.getActiveNetwork();
            NetworkCapabilities capabilities = network == null ? null : manager.getNetworkCapabilities(network);
            return capabilities != null
                && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (SecurityException exception) {
            return true;
        }
    }

    boolean isTransportFailure(Exception exception) {
        if (exception instanceof IOException) return true;
        Throwable cause = exception.getCause();
        while (cause != null) {
            if (cause instanceof IOException) return true;
            cause = cause.getCause();
        }
        return false;
    }

    void setIdentity(String username, String role) throws Exception {
        if (currentCookie == null || currentCookie.trim().isEmpty()) {
            throw new IllegalStateException("The server did not issue an admin session cookie.");
        }
        sessionStore.save(currentCookie, username, role);
    }

    JSONObject savedIdentity() { return sessionStore.read(); }

    void clearSession() {
        currentCookie = null;
        sessionStore.clear();
        offlineStore.clearSensitiveData();
    }

    private JSONObject request(String method, String path, JSONObject body, String existingId, boolean replay) throws Exception {
        return request(method, path, body, existingId, replay, true);
    }

    private JSONObject request(String method, String path, JSONObject body, String existingId,
                               boolean replay, boolean queueOffline) throws Exception {
        validatePath(path);
        boolean mutation = queueOffline && isWorkspaceMutation(method, path);
        if (mutation && !hasValidatedInternet()) {
            if (existingId != null) throw new QueuedMutationException(existingId);
            JSONObject queued = offlineStore.enqueue(method, path, body, "QUEUED");
            throw new QueuedMutationException(queued.optString("id"));
        }

        String mutationId = existingId;
        if (mutation && mutationId == null) {
            mutationId = offlineStore.enqueue(method, path, body, "SENDING").optString("id");
        } else if (mutation && mutationId != null) {
            offlineStore.updatePending(mutationId, "SENDING", "");
        }

        HttpURLConnection connection = null;
        int receivedStatus = -1;
        try {
            connection = (HttpURLConnection) new URL(origin + path).openConnection();
            connection.setRequestMethod(method);
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(25_000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (currentCookie != null && !currentCookie.isEmpty()) connection.setRequestProperty("Cookie", currentCookie);
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            }
            int status = connection.getResponseCode();
            receivedStatus = status;
            captureCookie(connection);
            InputStream responseStream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String responseText = responseStream == null ? "" : new String(readAll(responseStream), StandardCharsets.UTF_8);
            JSONObject response = responseText.trim().isEmpty() ? new JSONObject() : new JSONObject(responseText);
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED && !"/api/auth/login".equals(path)) clearSession();
            if (status < 200 || status >= 300) {
                if (mutationId != null) {
                    if (status >= 500) offlineStore.updatePending(mutationId, "UNCERTAIN", "Сервер ответил ошибкой; проверьте запись перед повтором.");
                    else if (replay) offlineStore.updatePending(mutationId, "FAILED", errorText(response, status));
                    else offlineStore.removePending(mutationId);
                }
                throw new ApiException(status, errorText(response, status));
            }
            if (mutationId != null) offlineStore.completePending(mutationId);
            if ("GET".equals(method) && !path.startsWith("/api/auth/")) offlineStore.cache(path, response);
            return response;
        } catch (ApiException exception) {
            throw exception;
        } catch (Exception exception) {
            if (mutationId != null) {
                offlineStore.updatePending(mutationId, "UNCERTAIN", "Ответ сервера не получен; сначала проверьте сайт.");
                if (!replay) throw new UncertainMutationException(mutationId, exception);
            }
            if ("GET".equals(method) && isTransportException(exception) && !path.startsWith("/api/auth/")) {
                JSONObject cached = offlineStore.cached(path);
                if (cached != null) return cached;
            }
            if (receivedStatus >= 500 && mutationId != null && replay) {
                offlineStore.updatePending(mutationId, "UNCERTAIN", "Ответ сервера получен, но результат изменения нужно проверить.");
            }
            throw exception;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private JSONObject findPending(String id) {
        JSONArray pending = offlineStore.pending();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item != null && id.equals(item.optString("id"))) return item;
        }
        return null;
    }

    private static boolean isWorkspaceMutation(String method, String path) {
        return path.startsWith("/api/workspace/")
            && !path.startsWith("/api/workspace/team/users")
            && ("POST".equals(method) || "PATCH".equals(method) || "PUT".equals(method) || "DELETE".equals(method));
    }

    private static boolean isTransportException(Exception exception) {
        if (exception instanceof IOException) return true;
        Throwable cause = exception.getCause();
        while (cause != null) {
            if (cause instanceof IOException) return true;
            cause = cause.getCause();
        }
        return false;
    }

    private static void validatePath(String path) {
        if (path == null || !path.startsWith("/api/") || path.contains("..")) {
            throw new IllegalArgumentException("Invalid admin API path");
        }
    }

    private static String errorText(JSONObject response, int status) {
        JSONObject error = response.optJSONObject("error");
        return error == null ? "Запрос не выполнен (" + status + ")." : error.optString("message", "Запрос не выполнен.");
    }

    private void captureCookie(HttpURLConnection connection) {
        Map<String, List<String>> headers = connection.getHeaderFields();
        if (headers == null) return;
        List<String> values = headers.get("Set-Cookie");
        if (values == null) {
            for (Map.Entry<String, List<String>> header : headers.entrySet()) {
                if (header.getKey() != null && "Set-Cookie".equalsIgnoreCase(header.getKey())) {
                    values = header.getValue();
                    break;
                }
            }
        }
        if (values == null) return;
        for (String value : values) {
            if (value == null) continue;
            String firstPair = value.split(";", 2)[0].trim();
            if (firstPair.startsWith("life_samurai_admin=")) {
                if (value.contains("Max-Age=0") || firstPair.endsWith("=")) {
                    currentCookie = null;
                    sessionStore.clear();
                } else {
                    currentCookie = firstPair;
                }
                return;
            }
        }
    }

    private static byte[] readAll(InputStream stream) throws Exception {
        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toByteArray();
        }
    }

    private static byte[] readLimited(InputStream stream, int maximumBytes) throws Exception {
        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            int total = 0;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > maximumBytes) throw new IOException("Файл больше допустимых 10 МиБ.");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }
}
