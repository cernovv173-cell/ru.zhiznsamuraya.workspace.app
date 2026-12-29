import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("the Android wrapper opens the HTTPS admin route without embedded credentials", () => {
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

test("the app never permits cleartext traffic or file access from WebView", () => {
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /usesCleartextTraffic="false"/);
  const siteView = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/AdminSiteView.java");
  assert.match(siteView, /setAllowFileAccess\(false\)/);
  assert.match(siteView, /setAllowContentAccess\(false\)/);
  assert.match(siteView, /MIXED_CONTENT_NEVER_ALLOW/);
});

test("first launch requires a local PIN before loading the admin site", () => {
  const activity = read("android/app/src/main/java/ru/zhiznsamuraya/workspace/app/MainActivity.java");
  assert.match(activity, /if \(appSettings\.hasPin\(\)\)\s*\{\s*showGate\(false\)/);
  assert.match(activity, /showGate\(true\)/);
  assert.match(activity, /FLAG_SECURE/);
  assert.match(activity, /scheduleInactivityLock\(\)/);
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
