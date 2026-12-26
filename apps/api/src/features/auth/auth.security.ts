import type { Request, RequestHandler } from "express";
import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

import { HttpError } from "../../lib/http/http-error.js";

export const ADMIN_COOKIE_NAME = "life_samurai_admin";
const SESSION_DURATION_SECONDS = 12 * 60 * 60;
const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;

export type AdminAuthConfig = {
  readonly username: string;
  readonly passwordSalt: string;
  readonly passwordHash: string;
  readonly sessionSecret: string;
  readonly secureCookies: boolean;
};

const constantTimeEqual = (left: Buffer, right: Buffer) =>
  left.length === right.length && timingSafeEqual(left, right);

export const verifyAdminCredentials = (
  username: string,
  password: string,
  auth: AdminAuthConfig,
) => {
  const usernameMatches = constantTimeEqual(
    createHash("sha256").update(username).digest(),
    createHash("sha256").update(auth.username).digest(),
  );
  const actualHash = scryptSync(
    password,
    Buffer.from(auth.passwordSalt, "hex"),
    64,
    SCRYPT_OPTIONS,
  );
  const expectedHash = Buffer.from(auth.passwordHash, "hex");
  return usernameMatches && constantTimeEqual(actualHash, expectedHash);
};

export const createAdminSessionToken = (
  sessionSecret: string,
  now = Date.now(),
) => {
  const expiresAt = Math.floor(now / 1000) + SESSION_DURATION_SECONDS;
  const payload = `${expiresAt}.${randomBytes(32).toString("base64url")}`;
  const signature = createHmac("sha256", sessionSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
};

export const isValidAdminSession = (
  token: string | undefined,
  sessionSecret: string,
  now = Date.now(),
) => {
  if (!token) return false;
  const [expiry, nonce, signature, extra] = token.split(".");
  if (!expiry || !nonce || !signature || extra !== undefined) return false;
  const expiresAt = Number(expiry);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(now / 1000))
    return false;
  const payload = `${expiry}.${nonce}`;
  const expected = createHmac("sha256", sessionSecret).update(payload).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return constantTimeEqual(expected, provided);
};

export const readAdminCookie = (request: Request) => {
  const cookieHeader = request.header("cookie");
  if (!cookieHeader) return undefined;
  const prefix = `${ADMIN_COOKIE_NAME}=`;
  const entry = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!entry) return undefined;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return undefined;
  }
};

export const readAdminSessionToken = (request: Request) => {
  const authorization = request.header("authorization");
  if (authorization !== undefined) {
    const match = /^Bearer ([^\s]+)$/u.exec(authorization);
    return match?.[1];
  }
  return readAdminCookie(request);
};

export const createAdminCookie = (token: string, secure: boolean) =>
  `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_DURATION_SECONDS}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;

export const clearAdminCookie = (secure: boolean) =>
  `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;

export const requireAdmin =
  (auth: AdminAuthConfig): RequestHandler =>
  (request, _response, next) => {
    if (
      !isValidAdminSession(readAdminSessionToken(request), auth.sessionSecret)
    ) {
      next(
        new HttpError(
          401,
          "ADMIN_REQUIRED",
          "Войдите, чтобы открыть рабочую зону.",
        ),
      );
      return;
    }
    next();
  };

export const createLoginAttemptLimiter = (options?: {
  readonly maxPerAddress?: number;
  readonly maxGlobal?: number;
  readonly windowMilliseconds?: number;
}) => {
  const maxPerAddress = options?.maxPerAddress ?? 5;
  const maxGlobal = options?.maxGlobal ?? 30;
  const windowMilliseconds = options?.windowMilliseconds ?? 15 * 60_000;
  const attempts = new Map<string, { count: number; resetAt: number }>();
  let global = { count: 0, resetAt: 0 };

  const refresh = (key: string, now: number) => {
    const current = attempts.get(key);
    if (!current || current.resetAt <= now) {
      const next = { count: 0, resetAt: now + windowMilliseconds };
      attempts.set(key, next);
      return next;
    }
    return current;
  };

  return {
    isBlocked(address: string, now = Date.now()) {
      const local = refresh(address, now);
      if (global.resetAt <= now)
        global = { count: 0, resetAt: now + windowMilliseconds };
      return local.count >= maxPerAddress || global.count >= maxGlobal;
    },
    recordFailure(address: string, now = Date.now()) {
      const local = refresh(address, now);
      if (global.resetAt <= now)
        global = { count: 0, resetAt: now + windowMilliseconds };
      local.count += 1;
      global.count += 1;
    },
    clearAddress(address: string) {
      attempts.delete(address);
    },
  };
};
