import {
  type NextFunction,
  type Request,
  type Response,
  Router,
} from "express";
import { z } from "zod";

import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { AdminAuthConfig } from "./auth.security.js";
import {
  clearAdminCookie,
  createAdminCookie,
  createAdminSessionToken,
  createLoginAttemptLimiter,
  isValidAdminSession,
  readAdminSessionToken,
  verifyAdminCredentials,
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

export const createAuthRouter = (auth: AdminAuthConfig): Router => {
  const router = Router();
  const limiter = createLoginAttemptLimiter();

  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/session", (request, response) => {
    const valid = isValidAdminSession(
      readAdminSessionToken(request),
      auth.sessionSecret,
    );
    if (!valid) {
      response.status(401).json({
        error: {
          code: "ADMIN_REQUIRED",
          message: "Войдите, чтобы продолжить.",
        },
      });
      return;
    }
    response.json({ authenticated: true, username: auth.username });
  });

  const handleLogin =
    (returnToken: boolean) =>
    (request: Request, response: Response, next: NextFunction) => {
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

      if (!verifyAdminCredentials(body.username, body.password, auth)) {
        limiter.recordFailure(address);
        next(
          new HttpError(
            401,
            "INVALID_CREDENTIALS",
            "Неверный логин или пароль.",
          ),
        );
        return;
      }

      limiter.clearAddress(address);
      const token = createAdminSessionToken(auth.sessionSecret);
      if (!returnToken) {
        response.setHeader(
          "Set-Cookie",
          createAdminCookie(token, auth.secureCookies),
        );
      }
      response.status(200).json({
        authenticated: true,
        username: auth.username,
        ...(returnToken ? { accessToken: token } : {}),
      });
    };

  router.post(
    "/login",
    validateRequest({ body: loginSchema }),
    handleLogin(false),
  );
  router.post(
    "/mobile/login",
    validateRequest({ body: loginSchema }),
    handleLogin(true),
  );

  clearSession(router, auth);
  return router;
};
