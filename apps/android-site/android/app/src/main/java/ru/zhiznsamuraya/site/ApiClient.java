package ru.zhiznsamuraya.site;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** HTTPS client for the public API used by the website and this native app. */
final class ApiClient {
    private static final int CONNECT_TIMEOUT_MS = 12000;
    private static final int READ_TIMEOUT_MS = 18000;
    private final URL siteRoot;

    ApiClient(String siteUrl) throws Exception {
        URL parsed = new URL(siteUrl);
        if (!"https".equalsIgnoreCase(parsed.getProtocol()) || parsed.getHost() == null
                || parsed.getUserInfo() != null) {
            throw new IllegalArgumentException("An HTTPS site URL without credentials is required.");
        }
        this.siteRoot = new URL(parsed.getProtocol(), parsed.getHost(), parsed.getPort(), "/");
    }

    JSONObject get(String path) throws Exception {
        HttpURLConnection connection = open(new URL(siteRoot, path));
        connection.setRequestMethod("GET");
        connection.setRequestProperty("Accept", "application/json");
        try {
            int status = connection.getResponseCode();
            String body = readResponse(connection, status);
            if (status < 200 || status >= 300) throw new IOException("The website returned HTTP " + status);
            return new JSONObject(body);
        } finally {
            connection.disconnect();
        }
    }

    JSONObject post(String path, JSONObject payload) throws Exception {
        HttpURLConnection connection = open(new URL(siteRoot, path));
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
        try {
            connection.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(bytes);
            }
            int status = connection.getResponseCode();
            String body = readResponse(connection, status);
            if (status < 200 || status >= 300) throw new IOException("The website returned HTTP " + status);
            return new JSONObject(body);
        } finally {
            connection.disconnect();
        }
    }

    Bitmap getImage(String imageUrl) throws Exception {
        URL url = new URL(siteRoot, imageUrl);
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getUserInfo() != null) {
            throw new IllegalArgumentException("Images must use HTTPS.");
        }
        HttpURLConnection connection = open(url);
        connection.setRequestMethod("GET");
        connection.setRequestProperty("Accept", "image/*");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new IOException("Image request failed.");
            int length = connection.getContentLength();
            if (length > 15 * 1024 * 1024) throw new IOException("Image is too large.");
            byte[] bytes;
            try (InputStream input = connection.getInputStream()) {
                bytes = readBytes(input, 15 * 1024 * 1024);
            }
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            options.inSampleSize = Math.max(1, Math.max(options.outWidth, options.outHeight) / 1200);
            options.inJustDecodeBounds = false;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        } finally {
            connection.disconnect();
        }
    }

    private HttpURLConnection open(URL url) throws Exception {
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getUserInfo() != null) {
            throw new IllegalArgumentException("Only HTTPS requests are allowed.");
        }
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        return connection;
    }

    private static String readResponse(HttpURLConnection connection, int status) throws IOException {
        InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        if (stream == null) return "{}";
        try (InputStream input = stream) {
            return new String(readBytes(input, 1024 * 1024), StandardCharsets.UTF_8);
        }
    }

    private static byte[] readBytes(InputStream input, int maxBytes) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (output.size() + count > maxBytes) throw new IOException("Response is too large.");
            output.write(buffer, 0, count);
        }
        return output.toByteArray();
    }
}
