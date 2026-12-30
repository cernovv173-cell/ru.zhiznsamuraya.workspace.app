import type { Request, RequestHandler } from "express";
import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";

export const ADMIN_COOKIE_NAME = "life_samurai_admin";
const SESSION_DURATION_SECONDS = 12 * 60 * 60;
const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;

export type AdminRole = "OWNER" | "EDITOR" | "FINANCE" | "VIEWER";

export type AdminSessionIdentity = {
  readonly userId: string | null;
  readonly username: string;
  readonly role: AdminRole;
};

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
  identity?: AdminSessionIdentity,
) => {
  const expiresAt = Math.floor(now / 1000) + SESSION_DURATION_SECONDS;
  const nonce = identity
    ? Buffer.from(
        JSON.stringify({
          nonce: randomBytes(24).toString("base64url"),
          userId: identity.userId,
          username: identity.username,
          role: identity.role,
        }),
      ).toString("base64url")
    : randomBytes(32).toString("base64url");
  const payload = `${expiresAt}.${nonce}`;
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

export const readAdminSessionToken = (request: Request) =>
  readAdminCookie(request);

const isAdminRole = (value: unknown): value is AdminRole =>
  value === "OWNER" ||
  value === "EDITOR" ||
  value === "FINANCE" ||
  value === "VIEWER";

const getSessionClaims = (token: string): AdminSessionIdentity | null => {
  const [, nonce] = token.split(".");
  if (!nonce) return null;
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(nonce, "base64url").toString("utf8"),
    );
    if (!claims || typeof claims !== "object") return null;
    const record = claims as Record<string, unknown>;
    if (
      typeof record.username !== "string" ||
      !isAdminRole(record.role) ||
      (record.userId !== null && typeof record.userId !== "string")
    )
      return null;
    return {
      userId: record.userId,
      username: record.username,
      role: record.role,
    };
  } catch {
    return null;
  }
};

export const resolveAdminSession = async (
  token: string | undefined,
  auth: AdminAuthConfig,
  database?: DatabaseClient,
): Promise<AdminSessionIdentity | null> => {
  if (!token || !isValidAdminSession(token, auth.sessionSecret)) return null;
  const claims = getSessionClaims(token);
  if (!claims)
    return {
      userId: null,
      username: auth.username,
      role: "OWNER",
    };
  if (!claims.userId || !database) return null;
  const user = await database.workspaceAdminUser.findUnique({
    where: { id: claims.userId },
    select: { id: true, username: true, role: true, active: true },
  });
  if (!user?.active) return null;
  return {
    userId: user.id,
    username: user.username,
    role: user.role,
  };
};

export const createAdminCookie = (token: string, secure: boolean) =>
  `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_DURATION_SECONDS}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;

export const clearAdminCookie = (secure: boolean) =>
  `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;

export const requireAdmin =
  (auth: AdminAuthConfig, database?: DatabaseClient): RequestHandler =>
  (request, response, next) => {
    void resolveAdminSession(readAdminSessionToken(request), auth, database)
      .then((identity) => {
        if (!identity) {
          next(
            new HttpError(
              401,
              "ADMIN_REQUIRED",
              "Войдите, чтобы открыть рабочую зону.",
            ),
          );
          return;
        }
        response.locals.adminSession = identity;
        next();
      })
      .catch(next);
  };

const financePath =
  /^\/projects\/[^/]+\/(?:payments|expenses|payment-stages)(?:\/[^/]+(?:\/receive)?)?$/u;
const paymentFileUploadPath = /^\/projects\/[^/]+\/files$/u;

export const requireWorkspaceRole =
  (): RequestHandler => (request, response, next) => {
    const identity = response.locals.adminSession as
      AdminSessionIdentity | undefined;
    const role = identity?.role ?? "VIEWER";
    const path = request.path;
    const method = request.method.toUpperCase();
    const ownerOnly =
      path.startsWith("/team/") ||
      path.startsWith("/public-reviews") ||
      path.includes("-credentials") ||
      path.includes("/portal/max/") ||
      path.startsWith("/max-portal/");
    if (role === "OWNER") return next();
    if (ownerOnly) {
      next(
        new HttpError(
          403,
          "ROLE_FORBIDDEN",
          "Это действие доступно владельцу.",
        ),
      );
      return;
    }
    if (method === "GET" || method === "HEAD") return next();
    if (role === "EDITOR" && method !== "DELETE" && !financePath.test(path))
      return next();
    const paymentFileUpload =
      method === "POST" &&
      paymentFileUploadPath.test(path) &&
      request.header("x-project-file-context-type") === "PAYMENT";
    if (
      role === "FINANCE" &&
      method === "POST" &&
      (financePath.test(path) || paymentFileUpload)
    )
      return next();
    next(
      new HttpError(
        403,
        "ROLE_FORBIDDEN",
        "У вашей роли нет права выполнить это действие.",
      ),
    );
  };

export const hashAdminPassword = (password: string) => {
  const salt = randomBytes(16);
  const passwordHash = scryptSync(password, salt, 64, SCRYPT_OPTIONS).toString(
    "hex",
  );
  return { passwordSalt: salt.toString("hex"), passwordHash };
};

export const verifyAdminUserPassword = (
  password: string,
  passwordSalt: string,
  passwordHash: string,
) => {
  try {
    const actualHash = scryptSync(
      password,
      Buffer.from(passwordSalt, "hex"),
      64,
      SCRYPT_OPTIONS,
    );
    return constantTimeEqual(actualHash, Buffer.from(passwordHash, "hex"));
  } catch {
    return false;
  }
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
