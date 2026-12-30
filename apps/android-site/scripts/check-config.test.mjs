import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");

const mainSource = () => read("android/app/src/main/java/ru/zhiznsamuraya/site/MainActivity.java");

test("the configured website address is HTTPS and contains no credentials", () => {
  const config = JSON.parse(read("config/mobile.json"));
  const url = new URL(config.url);
  assert.equal(url.protocol, "https:");
  assert.ok(url.hostname);
  assert.equal(url.username, "");
  assert.equal(url.password, "");
});

test("Android packages the canonical configuration and keeps the established app identity", () => {
  const gradle = read("android/app/build.gradle");
  const assets = gradle.match(/assets.srcDirs = \['([^']+)'\]/)?.[1];
  assert.ok(assets, "Android assets source directory is missing");
  const canonical = resolve(root, "config/mobile.json");
  assert.equal(resolve(root, "android/app", assets, "mobile.json"), canonical);
  assert.match(gradle, /namespace 'ru\.zhiznsamuraya\.site'/);
  assert.match(gradle, /applicationId 'ru\.zhiznsamuraya\.site'/);
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android.permission.INTERNET/);
});

test("the app is native and uses the website public-data endpoints", () => {
  const main = mainSource();
  const api = read("android/app/src/main/java/ru/zhiznsamuraya/site/ApiClient.java");
  assert.doesNotMatch(main, /WebView|webView|loadUrl\s*\(/);
  assert.doesNotMatch(main, /addJavascriptInterface\s*\(/);
  for (const endpoint of [
    "/api/public/service-prices",
    "/api/public/portfolio",
    "/api/public/reviews",
    "/api/public/homepage-announcement",
  ]) assert.ok(main.includes(endpoint), `Missing public endpoint ${endpoint}`);
  assert.match(api, /Only HTTPS requests are allowed/);
  assert.match(api, /setInstanceFollowRedirects\(false\)/);
  assert.match(main, /public_site_cache/);
  assert.ok(!existsSync(resolve(root, "android/app/src/main/java/ru/zhiznsamuraya/site/BrowserClient.java")));
});

test("native lead and review forms preserve the website's public API contracts", () => {
  const main = mainSource();
  for (const key of ["name", "phone", "task", "consent", "website"]) {
    assert.match(main, new RegExp(`payload\\.put\\("${key}"`), `Lead request is missing ${key}`);
  }
  for (const key of ["displayName", "reviewText", "publicationConsent"]) {
    assert.match(main, new RegExp(`payload\\.put\\("${key}"`), `Review request is missing ${key}`);
  }
  assert.match(main, /payload\.put\("website", ""\)/);
  assert.match(main, /reviewText\.length\(\) < 10/);
  assert.match(main, /task\.length\(\) > 1800/);
  assert.match(main, /returnScreen = "reviews"/);
});

test("the pinned Gradle Wrapper has its expected checksum and executable launcher", () => {
  const wrapper = readFileSync(resolve(root, "android/gradle/wrapper/gradle-wrapper.jar"));
  assert.equal(
    createHash("sha256").update(wrapper).digest("hex"),
    "81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f",
  );
  assert.match(read("android/gradle/wrapper/gradle-wrapper.properties"), /distributionSha256Sum=[a-f0-9]{64}/);
  assert.ok(statSync(resolve(root, "android/gradlew")).mode & 0o111);
});

test("Android signing credentials are kept out of version control", () => {
  const ignored = read(".gitignore").split(/\r?\n/);
  assert.ok(ignored.includes("android/signing.properties"));
  assert.ok(ignored.includes("android/signing/"));
  assert.match(read("android/signing.properties.example"), /^storePassword=$/m);
  assert.match(read("android/signing.properties.example"), /^keyPassword=$/m);
});
