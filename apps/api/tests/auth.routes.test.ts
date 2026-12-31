import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import pino from "pino";

import { createApp } from "../src/app.js";
import { readConfig } from "../src/lib/config.js";

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const password = "route-test-password-that-is-not-a-real-credential";
const salt = randomBytes(16);
const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: salt.toString("hex"),
  ADMIN_PASSWORD_HASH: scryptSync(password, salt, 64, SCRYPT_OPTIONS).toString(
    "hex",
  ),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

test("auth routes expose only the login screen state and require a valid admin session", async () => {
  const app = createApp({ config, logger: pino({ enabled: false }) });
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauthenticatedSession = await fetch(`${baseUrl}/api/auth/session`);
    assert.equal(unauthenticatedSession.status, 401);
    assert.equal(
      unauthenticatedSession.headers.get("cache-control"),
      "no-store",
    );
    const privateDataWithoutCookie = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(privateDataWithoutCookie.status, 401);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "operator",
        password: "not-the-test-password",
      }),
    });
    assert.equal(badLogin.status, 401);

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "operator", password }),
    });
    assert.equal(login.status, 200);
    assert.deepEqual(await login.json(), {
      authenticated: true,
      username: "operator",
      role: "OWNER",
    });
    const setCookie = login.headers.get("set-cookie");
    assert.ok(setCookie?.includes("HttpOnly"));
    assert.ok(setCookie?.includes("SameSite=Strict"));
    const cookie = setCookie?.split(";", 1)[0];
    assert.ok(cookie);

    const authenticatedSession = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Cookie: cookie },
    });
    assert.equal(authenticatedSession.status, 200);
    assert.deepEqual(await authenticatedSession.json(), {
      authenticated: true,
      username: "operator",
      role: "OWNER",
    });

    const privateDataWithCookie = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(privateDataWithCookie.status, 503);

    const bearerToken = decodeURIComponent(
      cookie.slice(cookie.indexOf("=") + 1),
    );
    const privateDataWithBearer = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    assert.equal(privateDataWithBearer.status, 401);

    const bearerSession = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    assert.equal(bearerSession.status, 401);

    const mobileLogin = await fetch(`${baseUrl}/api/auth/mobile/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "operator", password }),
    });
    assert.equal(mobileLogin.status, 404);

    const mobileRelease = await fetch(
      `${baseUrl}/api/workspace/mobile-app/android`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(mobileRelease.status, 404);

    const mobileDownload = await fetch(
      `${baseUrl}/api/workspace/mobile-app/android/download`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(mobileDownload.status, 404);

    const webPreflight = await fetch(`${baseUrl}/api/auth/session`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://127.0.0.1:5173",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(webPreflight.status, 204);
    assert.equal(
      webPreflight.headers.get("access-control-allow-origin"),
      "http://127.0.0.1:5173",
    );
    assert.doesNotMatch(
      webPreflight.headers.get("access-control-allow-headers") ?? "",
      /Authorization/u,
    );

    const rejectedOrigin = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Origin: "https://unapproved.example" },
    });
    assert.equal(rejectedOrigin.status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
