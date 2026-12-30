package ru.zhiznsamuraya.workspace.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

final class AndroidUpdateManager {
    interface Listener {
        void onUpdateAvailable(Release release);
    }

    static final class Release {
        final int versionCode;
        final String versionName;
        final String packageName;
        final String releaseNotes;
        final long sizeBytes;
        final String sha256;

        Release(int versionCode, String versionName, String packageName,
                String releaseNotes, long sizeBytes, String sha256) {
            this.versionCode = versionCode;
            this.versionName = versionName;
            this.packageName = packageName;
            this.releaseNotes = releaseNotes;
            this.sizeBytes = sizeBytes;
            this.sha256 = sha256;
        }
    }

    private static final long MAX_APK_BYTES = 200L * 1024L * 1024L;
    private final Activity activity;
    private final AdminSiteView adminSite;
    private final Listener listener;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean requestRunning = new AtomicBoolean(false);
    private volatile int lastPromptedVersionCode;
    private File pendingInstallerFile;
    private boolean waitingForInstallPermission;

    AndroidUpdateManager(Activity activity, AdminSiteView adminSite, Listener listener) {
        this.activity = activity;
        this.adminSite = adminSite;
        this.listener = listener;
    }

    void checkForUpdate() {
        if (!adminSite.isConfigured() || !requestRunning.compareAndSet(false, true)) return;
        executor.execute(() -> {
            Release release = null;
            try {
                String cookie = CookieManager.getInstance().getCookie(adminSite.getHomeUrl());
                if (cookie == null || cookie.trim().isEmpty()) return;
                HttpURLConnection connection = openConnection(adminSite.getLatestUpdateUrl(), cookie);
                try {
                    if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
                    JSONObject payload = new JSONObject(readText(connection.getInputStream()));
                    if (payload.isNull("release")) return;
                    JSONObject value = payload.getJSONObject("release");
                    int code = value.getInt("versionCode");
                    String name = value.getString("versionName");
                    String packageName = value.getString("packageName");
                    long size = value.getLong("sizeBytes");
                    String hash = value.getString("sha256");
                    if (code <= BuildConfig.VERSION_CODE
                        || !BuildConfig.APPLICATION_ID.equals(packageName)
                        || size <= 0L || size > MAX_APK_BYTES
                        || !hash.matches("[a-fA-F0-9]{64}")) return;
                    release = new Release(
                        code,
                        name,
                        packageName,
                        value.optString("releaseNotes", ""),
                        size,
                        hash.toLowerCase()
                    );
                } finally {
                    connection.disconnect();
                }
            } catch (Exception ignored) {
                // Update checks are optional; a network or session issue must not block app access.
            } finally {
                requestRunning.set(false);
            }
            if (release != null && release.versionCode != lastPromptedVersionCode) {
                lastPromptedVersionCode = release.versionCode;
                Release available = release;
                activity.runOnUiThread(() -> listener.onUpdateAvailable(available));
            }
        });
    }

    void downloadAndInstall(Release release) {
        if (release == null || !BuildConfig.APPLICATION_ID.equals(release.packageName)) return;
        if (!requestRunning.compareAndSet(false, true)) return;
        Toast.makeText(activity, "Загружаем обновление…", Toast.LENGTH_SHORT).show();
        executor.execute(() -> {
            File apk = null;
            String failure = null;
            try {
                String cookie = CookieManager.getInstance().getCookie(adminSite.getHomeUrl());
                if (cookie == null || cookie.trim().isEmpty()) {
                    throw new IllegalStateException("Требуется войти в админку заново.");
                }
                apk = downloadAndVerify(release, cookie);
            } catch (Exception exception) {
                failure = exception instanceof UpdateException
                    ? exception.getMessage()
                    : "Не удалось скачать или проверить APK. Проверьте вход и соединение.";
            } finally {
                requestRunning.set(false);
            }
            File verifiedApk = apk;
            String message = failure;
            activity.runOnUiThread(() -> {
                if (message != null) {
                    lastPromptedVersionCode = 0;
                    Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
                } else if (verifiedApk != null) {
                    beginInstall(verifiedApk);
                }
            });
        });
    }

    void onResume() {
        if (!waitingForInstallPermission) return;
        waitingForInstallPermission = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !activity.getPackageManager().canRequestPackageInstalls()) {
            pendingInstallerFile = null;
            Toast.makeText(activity, "Установка не разрешена. Обновление не установлено.", Toast.LENGTH_LONG).show();
            return;
        }
        if (pendingInstallerFile != null) launchInstaller(pendingInstallerFile);
    }

    void close() {
        executor.shutdownNow();
    }

    private HttpURLConnection openConnection(String url, String cookie) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestMethod("GET");
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "application/json, application/vnd.android.package-archive");
        connection.setRequestProperty("Cookie", cookie);
        return connection;
    }

    private File downloadAndVerify(Release release, String cookie) throws Exception {
        HttpURLConnection connection = openConnection(
            adminSite.getApkUrl(release.versionCode), cookie
        );
        File directory = new File(activity.getCacheDir(), "updates");
        if (!directory.exists() && !directory.mkdirs()) {
            connection.disconnect();
            throw new UpdateException("Не удалось подготовить временное место для обновления.");
        }
        File partial = new File(directory, "update-" + release.versionCode + ".apk.part");
        File apk = new File(directory, "update-" + release.versionCode + ".apk");
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new UpdateException("Сервер не выдал APK. Войдите в админку и повторите попытку.");
            }
            String responseHash = connection.getHeaderField("X-Android-App-SHA256");
            if (responseHash == null || !release.sha256.equalsIgnoreCase(responseHash)) {
                throw new UpdateException("Контрольная сумма APK не совпала с описанием версии.");
            }
            long contentLength = connection.getContentLengthLong();
            if (contentLength > 0L && contentLength != release.sizeBytes) {
                throw new UpdateException("Размер APK не совпал с описанием версии.");
            }
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long total = 0L;
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(partial, false)) {
                byte[] buffer = new byte[32768];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_APK_BYTES || total > release.sizeBytes) {
                        throw new UpdateException("APK превышает допустимый размер.");
                    }
                    digest.update(buffer, 0, count);
                    output.write(buffer, 0, count);
                }
                output.getFD().sync();
            }
            if (total != release.sizeBytes || !release.sha256.equals(toHex(digest.digest()))) {
                throw new UpdateException("APK повреждён или его контрольная сумма не совпала.");
            }
            PackageInfo archive = readArchiveInfo(partial);
            if (archive == null
                || !BuildConfig.APPLICATION_ID.equals(archive.packageName)
                || !release.packageName.equals(archive.packageName)
                || archive.versionCode != release.versionCode
                || !release.versionName.equals(archive.versionName)) {
                throw new UpdateException("APK не соответствует указанному пакету или версии.");
            }
            PackageInfo installed = readInstalledInfo();
            if (!signerDigests(installed).equals(signerDigests(archive))) {
                throw new UpdateException("Подпись APK отличается от установленного приложения. Установка отменена.");
            }
            if (apk.exists() && !apk.delete()) {
                throw new UpdateException("Не удалось заменить временный APK.");
            }
            if (!partial.renameTo(apk)) {
                throw new UpdateException("Не удалось подготовить проверенный APK к установке.");
            }
            return apk;
        } finally {
            connection.disconnect();
            if (partial.exists()) partial.delete();
        }
    }

    private PackageInfo readArchiveInfo(File apk) throws UpdateException {
        PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(
            apk.getAbsolutePath(), signatureFlags()
        );
        if (info == null) throw new UpdateException("Android не распознал файл как APK.");
        return info;
    }

    private PackageInfo readInstalledInfo() throws Exception {
        return activity.getPackageManager().getPackageInfo(
            BuildConfig.APPLICATION_ID, signatureFlags()
        );
    }

    private int signatureFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
    }

    private List<String> signerDigests(PackageInfo info) throws Exception {
        Signature[] signatures;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            && info.signingInfo != null) {
            signatures = info.signingInfo.getApkContentsSigners();
        } else {
            signatures = info.signatures;
        }
        if (signatures == null || signatures.length == 0) {
            throw new UpdateException("Не удалось проверить подпись установленного приложения.");
        }
        List<String> digests = new ArrayList<>();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (Signature signature : signatures) {
            digest.reset();
            digests.add(toHex(digest.digest(signature.toByteArray())));
        }
        Collections.sort(digests);
        return digests;
    }

    private String readText(InputStream stream) throws Exception {
        try (InputStream input = stream; java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toString("UTF-8");
        }
    }

    private String toHex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) result.append(String.format(java.util.Locale.ROOT, "%02x", value & 0xff));
        return result.toString();
    }

    private void beginInstall(File apk) {
        pendingInstallerFile = apk;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !activity.getPackageManager().canRequestPackageInstalls()) {
            new android.app.AlertDialog.Builder(activity)
                .setTitle("Разрешить установку обновления")
                .setMessage("Android откроет системные настройки для этого приложения. Разрешите установку из этого источника, затем подтвердите установку в системном окне.")
                .setNegativeButton("Позже", (dialog, which) -> pendingInstallerFile = null)
                .setPositiveButton("Открыть настройки", (dialog, which) -> openInstallPermissionSettings())
                .show();
            return;
        }
        launchInstaller(apk);
    }

    private void openInstallPermissionSettings() {
        if (pendingInstallerFile == null) return;
        waitingForInstallPermission = true;
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + activity.getPackageName())
            );
            activity.startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            waitingForInstallPermission = false;
            pendingInstallerFile = null;
            Toast.makeText(activity, "Не удалось открыть настройки установки приложений.", Toast.LENGTH_LONG).show();
        }
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(
                activity,
                BuildConfig.APPLICATION_ID + ".fileprovider",
                apk
            );
            Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.putExtra(Intent.EXTRA_RETURN_RESULT, true);
            activity.startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(activity, "На устройстве не найден установщик Android.", Toast.LENGTH_LONG).show();
        } catch (IllegalArgumentException exception) {
            Toast.makeText(activity, "Не удалось передать APK системному установщику.", Toast.LENGTH_LONG).show();
        }
    }

    private static final class UpdateException extends Exception {
        UpdateException(String message) {
            super(message);
        }
    }
}
