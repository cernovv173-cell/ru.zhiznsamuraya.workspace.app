import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("the configured site URL is valid HTTPS without embedded credentials", () => {
  const config = JSON.parse(read("config/mobile.json"));
  const url = new URL(config.url);
  assert.equal(url.protocol, "https:");
  assert.ok(url.hostname);
  assert.equal(url.username, "");
  assert.equal(url.password, "");
});

test("Android packages the canonical website configuration and uses its own app ID", () => {
  const gradle = read("android/app/build.gradle");
  const assets = gradle.match(/assets.srcDirs = \['([^']+)'\]/)?.[1];
  assert.ok(assets, "Android assets source directory is missing");
  const canonical = resolve(root, "config/mobile.json");
  assert.equal(resolve(root, "android/app", assets, "mobile.json"), canonical);
  assert.match(gradle, /namespace 'ru\.zhiznsamuraya\.site'/);
  assert.match(gradle, /applicationId 'ru\.zhiznsamuraya\.site'/);
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /android:usesCleartextTraffic="false"/);
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /android.permission.INTERNET/);
});

test("the Android WebView blocks local files and mixed HTTP content", () => {
  const main = read("android/app/src/main/java/ru/zhiznsamuraya/site/MainActivity.java");
  assert.match(main, /setAllowFileAccess\(false\)/);
  assert.match(main, /setAllowContentAccess\(false\)/);
  assert.match(main, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.doesNotMatch(main, /addJavascriptInterface\s*\(/);
});

test("the pinned Gradle Wrapper has its expected checksum and executable launcher", () => {
  const wrapper = readFileSync(resolve(root, "android/gradle/wrapper/gradle-wrapper.jar"));
  assert.equal(
    createHash("sha256").update(wrapper).digest("hex"),
    "81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f",
  );
  assert.match(
    read("android/gradle/wrapper/gradle-wrapper.properties"),
    /distributionSha256Sum=[a-f0-9]{64}/,
  );
  assert.ok(statSync(resolve(root, "android/gradlew")).mode & 0o111);
});

test("Android signing credentials are kept out of version control", () => {
  const ignored = read(".gitignore").split(/\r?\n/);
  assert.ok(ignored.includes("android/signing.properties"));
  assert.ok(ignored.includes("android/signing/"));
  const example = read("android/signing.properties.example");
  assert.match(example, /^storePassword=$/m);
  assert.match(example, /^keyPassword=$/m);
});
