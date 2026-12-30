package ru.zhiznsamuraya.workspace.app;

import android.content.Context;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

/** Same-origin HTTPS client for the site's existing admin API. */
final class AdminApiClient {
    static final class ApiException extends Exception {
        final int statusCode;
        ApiException(int statusCode, String message) {
            super(message);
            this.statusCode = statusCode;
        }
    }

    private final AdminSessionStore sessionStore;
    private final String origin;
    private volatile String currentCookie;

    AdminApiClient(Context context, AdminSessionStore sessionStore) throws Exception {
        this.sessionStore = sessionStore;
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

    JSONObject get(String path) throws Exception { return request("GET", path, null); }
    JSONObject post(String path, JSONObject body) throws Exception { return request("POST", path, body); }
    JSONObject put(String path, JSONObject body) throws Exception { return request("PUT", path, body); }
    JSONObject patch(String path, JSONObject body) throws Exception { return request("PATCH", path, body); }
    JSONObject delete(String path) throws Exception { return request("DELETE", path, null); }

    void setIdentity(String username, String role) throws Exception {
        if (currentCookie == null || currentCookie.trim().isEmpty()) {
            throw new IllegalStateException("The server did not issue an admin session cookie.");
        }
        sessionStore.save(currentCookie, username, role);
    }

    void clearSession() {
        currentCookie = null;
        sessionStore.clear();
    }

    private JSONObject request(String method, String path, JSONObject body) throws Exception {
        if (path == null || !path.startsWith("/api/") || path.contains("..")) {
            throw new IllegalArgumentException("Invalid admin API path");
        }
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(origin + path).openConnection();
            connection.setRequestMethod(method);
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(25_000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (currentCookie != null && !currentCookie.isEmpty()) {
                connection.setRequestProperty("Cookie", currentCookie);
            }
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(payload);
                }
            }
            int status = connection.getResponseCode();
            captureCookie(connection);
            InputStream responseStream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String responseText = responseStream == null ? "" : new String(readAll(responseStream), StandardCharsets.UTF_8);
            JSONObject response = responseText.trim().isEmpty() ? new JSONObject() : new JSONObject(responseText);
            if (status == HttpURLConnection.HTTP_UNAUTHORIZED && !"/api/auth/login".equals(path)) {
                clearSession();
            }
            if (status < 200 || status >= 300) {
                JSONObject error = response.optJSONObject("error");
                String message = error == null ? "Запрос не выполнен (" + status + ")." : error.optString("message", "Запрос не выполнен.");
                throw new ApiException(status, message);
            }
            return response;
        } finally {
            if (connection != null) connection.disconnect();
        }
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
}
