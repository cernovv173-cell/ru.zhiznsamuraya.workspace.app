import {
  type NextFunction,
  type Request,
  type Response,
  Router,
} from "express";
import { z } from "zod";

import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import type { AdminAuthConfig } from "./auth.security.js";
import {
  clearAdminCookie,
  createAdminCookie,
  createAdminSessionToken,
  createLoginAttemptLimiter,
  readAdminSessionToken,
  resolveAdminSession,
  verifyAdminCredentials,
  verifyAdminUserPassword,
} from "./auth.security.js";

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});

const clearSession = (router: Router, auth: AdminAuthConfig) => {
  router.post("/logout", (_request, response) => {
    response.setHeader("Set-Cookie", clearAdminCookie(auth.secureCookies));
    response.status(200).json({ authenticated: false });
  });
};

export const createAuthRouter = (
  auth: AdminAuthConfig,
  database?: DatabaseClient,
): Router => {
  const router = Router();
  const limiter = createLoginAttemptLimiter();

  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/session", async (request, response, next) => {
    try {
      const identity = await resolveAdminSession(
        readAdminSessionToken(request),
        auth,
        database,
      );
      if (!identity) {
        response.status(401).json({
          error: {
            code: "ADMIN_REQUIRED",
            message: "Войдите, чтобы продолжить.",
          },
        });
        return;
      }
      response.json({
        authenticated: true,
        username: identity.username,
        role: identity.role,
      });
    } catch (error) {
      next(error);
    }
  });

  const handleLogin = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ) => {
    const body = response.locals.input.body as z.infer<typeof loginSchema>;
    const address = request.ip ?? request.socket.remoteAddress ?? "unknown";

    if (limiter.isBlocked(address)) {
      response.setHeader("Retry-After", "900");
      next(
        new HttpError(
          429,
          "LOGIN_RATE_LIMITED",
          "Слишком много попыток. Попробуйте через 15 минут.",
        ),
      );
      return;
    }

    let identity: {
      userId: string | null;
      username: string;
      role: "OWNER" | "EDITOR" | "FINANCE" | "VIEWER";
    } | null = verifyAdminCredentials(body.username, body.password, auth)
      ? { userId: null, username: auth.username, role: "OWNER" }
      : null;
    if (!identity && database) {
      const user = await database.workspaceAdminUser.findUnique({
        where: { username: body.username },
        select: {
          id: true,
          username: true,
          passwordSalt: true,
          passwordHash: true,
          role: true,
          active: true,
        },
      });
      if (
        user?.active &&
        verifyAdminUserPassword(
          body.password,
          user.passwordSalt,
          user.passwordHash,
        )
      ) {
        identity = {
          userId: user.id,
          username: user.username,
          role: user.role,
        };
      }
    }
    if (!identity) {
      limiter.recordFailure(address);
      next(
        new HttpError(401, "INVALID_CREDENTIALS", "Неверный логин или пароль."),
      );
      return;
    }

    limiter.clearAddress(address);
    const token = identity.userId
      ? createAdminSessionToken(auth.sessionSecret, Date.now(), identity)
      : createAdminSessionToken(auth.sessionSecret);
    response.setHeader(
      "Set-Cookie",
      createAdminCookie(token, auth.secureCookies),
    );
    response.status(200).json({
      authenticated: true,
      username: identity.username,
      role: identity.role,
    });
  };

  router.post("/login", validateRequest({ body: loginSchema }), handleLogin);

  clearSession(router, auth);
  return router;
};
