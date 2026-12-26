import assert from "node:assert/strict";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { test } from "node:test";

import {
  clearAdminCookie,
  createAdminCookie,
  createAdminSessionToken,
  createLoginAttemptLimiter,
  isValidAdminSession,
  verifyAdminCredentials,
} from "../src/features/auth/auth.security.js";

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const salt = randomBytes(16);
const testPassword = "test-only-secret-that-is-never-used-outside-tests";
const auth = {
  username: "operator",
  passwordSalt: salt.toString("hex"),
  passwordHash: scryptSync(testPassword, salt, 64, SCRYPT_OPTIONS).toString(
    "hex",
  ),
  sessionSecret: createHash("sha512").update("auth-test-only").digest("hex"),
  secureCookies: false,
};

test("admin credentials use the configured salted scrypt hash", () => {
  assert.equal(verifyAdminCredentials("operator", testPassword, auth), true);
  assert.equal(verifyAdminCredentials("wrong-user", testPassword, auth), false);
  assert.equal(
    verifyAdminCredentials("operator", "wrong-password", auth),
    false,
  );
});

test("admin sessions are signed, expire, and reject altered tokens", () => {
  const now = Date.UTC(2026, 11, 26, 12);
  const token = createAdminSessionToken(auth.sessionSecret, now);
  assert.equal(isValidAdminSession(token, auth.sessionSecret, now), true);
  assert.equal(
    isValidAdminSession(token, auth.sessionSecret, now + 13 * 60 * 60_000),
    false,
  );
  assert.equal(
    isValidAdminSession(`${token}x`, auth.sessionSecret, now),
    false,
  );
  assert.equal(
    isValidAdminSession(token, `${auth.sessionSecret}x`, now),
    false,
  );
});

test("admin cookies are HttpOnly, same-site, and secure only in production", () => {
  const devCookie = createAdminCookie("test-token", false);
  assert.match(devCookie, /HttpOnly/u);
  assert.match(devCookie, /SameSite=Strict/u);
  assert.doesNotMatch(devCookie, /; Secure/u);
  assert.match(createAdminCookie("test-token", true), /; Secure/u);
  assert.match(clearAdminCookie(true), /Max-Age=0/u);
  assert.match(clearAdminCookie(true), /; Secure/u);
});

test("login limiter blocks after the configured number of failures and resets expired windows", () => {
  const limiter = createLoginAttemptLimiter({
    maxPerAddress: 2,
    maxGlobal: 3,
    windowMilliseconds: 1_000,
  });
  assert.equal(limiter.isBlocked("127.0.0.1", 10_000), false);
  limiter.recordFailure("127.0.0.1", 10_000);
  limiter.recordFailure("127.0.0.1", 10_100);
  assert.equal(limiter.isBlocked("127.0.0.1", 10_200), true);
  assert.equal(limiter.isBlocked("127.0.0.2", 10_200), false);
  limiter.recordFailure("127.0.0.2", 10_200);
  assert.equal(limiter.isBlocked("127.0.0.3", 10_300), true);
  assert.equal(limiter.isBlocked("127.0.0.1", 11_100), false);
});
