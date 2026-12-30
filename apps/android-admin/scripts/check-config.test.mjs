import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("the native admin app targets the configured HTTPS website without embedded credentials", () => {
  const config = JSON.parse(read("config/mobile.json"));
  const url = new URL(config.url);
  assert.equal(url.protocol, "https:");
  assert.equal(url.pathname, "/workspace");
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.ok(url.hostname);
});

test("the Android package and namespace use the intended application identifier", () => {
  const gradle = read("android/app/build.gradle");
  assert.match(gradle, /namespace 'ru\.zhiznsamuraya\.workspace\.app'/);
  assert.match(gradle, /applicationId 'ru\.zhiznsamuraya\.workspace\.app'/);
});

test("the launcher is the native HTTPS admin app, not a WebView route", () => {
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  const client = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminApiClient.java");
  assert.match(manifest, /usesCleartextTraffic="false"/);
  assert.match(manifest, /android:name="\.NativeAdminActivity"[\s\S]*?android.intent.action.MAIN[\s\S]*?android.intent.category.LAUNCHER/);
  const legacyActivity = manifest.match(/<activity[^>]*android:name="\.MainActivity"[^>]*\/>/)?.[0] ?? "";
  assert.ok(legacyActivity);
  assert.doesNotMatch(legacyActivity, /android.intent.category.LAUNCHER/);
  assert.match(client, /https/);
  assert.match(activity, /\/api\/auth\/login/);
  assert.doesNotMatch(activity, /WebView/);
});

test("native admin preserves the local PIN, biometric and auto-lock protections", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  assert.match(activity, /showGate\(false\)/);
  assert.match(activity, /showGate\(true\)/);
  assert.match(activity, /FLAG_SECURE/);
  assert.match(activity, /scheduleInactivityLock\(\)/);
  assert.match(activity, /authenticateForUnlock\(\)/);
});

test("PIN verification uses a device Keystore HMAC rather than storing the PIN", () => {
  const settings = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AppSettings.java");
  assert.match(settings, /AndroidKeyStore/);
  assert.match(settings, /HmacSHA256/);
  assert.match(settings, /MessageDigest\.isEqual\(expected, actual\)/);
  assert.match(settings, /putString\(KEY_PIN_SIGNATURE, signature\)/);
  assert.doesNotMatch(settings, /putString\(["']pin["']/i);
  assert.match(settings, /MAX_FAILED_ATTEMPTS = 5/);
});

test("requested themes, default selections, sounds and quiet hours are represented", () => {
  const palette = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/ThemePalette.java");
  const settings = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AppSettings.java");
  const screen = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/SettingsScreen.java");
  for (const label of ["Тихая мастерская", "Киноварь", "Ночной додзё"]) {
    assert.ok(palette.includes(label), `missing theme label: ${label}`);
  }
  assert.match(settings, /getString\(KEY_THEME, ThemePalette\.NIGHT_DOJO\)/);
  assert.match(settings, /getBoolean\(KEY_REMINDER_SOUND, true\)/);
  assert.match(settings, /getBoolean\(KEY_DONE_SOUND, true\)/);
  assert.match(settings, /getBoolean\(KEY_QUIET_HOURS, true\)/);
  assert.match(screen, /22:00 до 08:00/);
  assert.match(screen, /режиме энергосбережения/);
});

test("the requested auto-lock options persist and default to one minute", () => {
  const settings = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AppSettings.java");
  const screen = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/SettingsScreen.java");
  assert.match(settings, /getLong\(KEY_AUTO_LOCK_MILLIS, 60_000L\)/);
  assert.match(screen, /Через 1 минуту/);
  assert.match(screen, /Через 5 минут/);
  assert.match(screen, /Через 15 минут/);
  assert.match(screen, /Не блокировать автоматически/);
  assert.match(screen, /Заблокировать сейчас/);
});

test("admin login, same-origin API calls and encrypted session persistence are present", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  const client = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminApiClient.java");
  const store = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminSessionStore.java");
  assert.match(activity, /\/api\/auth\/session/);
  assert.match(activity, /\/api\/auth\/logout/);
  for (const path of ["\/api\/workspace", "\/api\/workspace\/projects", "\/api\/workspace\/clients", "\/api\/workspace\/service-prices", "\/api\/workspace\/public-reviews"]) {
    assert.ok(activity.includes(path), `missing native admin API path ${path}`);
  }
  assert.match(client, /Set-Cookie/);
  assert.match(client, /Cookie/);
  assert.match(store, /AES\/GCM\/NoPadding/);
  assert.match(store, /AndroidKeyStore/);
  assert.match(store, /session_ciphertext/);
});

test("release builds require a persistent local signing key and configurable increasing versions", () => {
  const gradle = read("android/app/build.gradle");
  assert.match(gradle, /ANDROID_RELEASE_KEYSTORE_FILE/);
  assert.match(gradle, /ANDROID_RELEASE_KEYSTORE_PASSWORD/);
  assert.match(gradle, /ANDROID_RELEASE_KEY_ALIAS/);
  assert.match(gradle, /ANDROID_RELEASE_KEY_PASSWORD/);
  assert.match(gradle, /requestsRelease && !releaseSigningComplete/);
  assert.match(gradle, /ANDROID_VERSION_CODE/);
  assert.match(gradle, /ANDROID_VERSION_NAME/);
  assert.match(read(".gitignore"), /\*\.jks/);
  assert.match(read(".gitignore"), /\*\.keystore/);
});

test("the dashboard offers direct task creation and task filtering by deadline", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  assert.match(activity, /"＋ Задача"[\s\S]*?showCreateTaskDialog\(projects\)/);
  for (const label of ["Просрочено", "Сегодня", "Позже", "Без срока"]) assert.ok(activity.includes(label));
  assert.match(activity, /matchesTaskDateFilter\(row\[1\], taskDateFilter\)/);
  assert.match(activity, /taskStatusFilter/);
  assert.match(activity, /taskSortOrder/);
});

test("temporary order links expire, stay out of the offline queue, and open an editable SMS composer", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  const client = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminApiClient.java");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.match(activity, /showCreateOrderTrackingDialog\(clients, projects\)/);
  assert.match(activity, /expiresInDays/);
  assert.match(activity, /ACTION_SENDTO/);
  assert.match(activity, /setPositiveButton\("Подготовить SMS"/);
  assert.match(activity, /setPrimaryClip\(ClipData\.newPlainText/);
  assert.match(client, /postImmediate\(String path, JSONObject body\)/);
  assert.match(client, /request\("POST", path, body, null, false, false\)/);
  assert.match(client, /String siteUrlForPath\(String path\)/);
  assert.doesNotMatch(manifest, /android\.permission\.SEND_SMS/);
});

test("native navigation groups sections and projects expose contacts plus a communication plan", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  assert.match(activity, /showNavigationMenu\(\)/);
  for (const group of ["РАБОТА", "КЛИЕНТЫ И СВЯЗЬ", "ФИНАНСЫ", "САЙТ И КОНТЕНТ", "УПРАВЛЕНИЕ"]) assert.ok(activity.includes(group));
  assert.match(activity, /Контакты для связи/);
  assert.match(activity, /План общения/);
  assert.match(activity, /contact-interactions/);
  assert.match(activity, /\/contacts/);
  assert.match(activity, /COMPLETED/);
  assert.match(activity, /ACTION_SENDTO/);
});

test("event notifications are opt-in and cover tasks, deadlines and approvals", () => {
  const settings = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AppSettings.java");
  const screen = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/SettingsScreen.java");
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/NativeAdminActivity.java");
  const notifications = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminNotifications.java");
  assert.match(settings, /KEY_NEW_TASK_ALERTS, false/);
  assert.match(settings, /KEY_DEADLINE_CHANGE_ALERTS, false/);
  assert.match(settings, /KEY_APPROVAL_ALERTS, false/);
  for (const label of ["Новые задачи", "Изменение сроков задач", "Согласования"]) assert.ok(screen.includes(label));
  assert.match(activity, /checkWorkspaceEvents\(data\)/);
  assert.match(notifications, /showWorkspaceEvents/);
});
