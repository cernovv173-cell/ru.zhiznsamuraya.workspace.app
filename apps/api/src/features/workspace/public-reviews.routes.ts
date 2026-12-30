import { type RequestHandler, Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const publicReviewBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    reviewText: z.string().trim().min(10).max(2000),
    publicationConsent: z.literal(true),
    website: z.string().trim().max(120).default(""),
  })
  .strict();

const reviewStatusSchema = z.enum(["PUBLISHED", "REJECTED"]);
const reviewParamsSchema = z.object({ reviewId: z.uuid() });

const createReviewRateLimiter = ({
  limit = 5,
  windowMilliseconds = 15 * 60_000,
  maxAddresses = 2_000,
}: {
  readonly limit?: number;
  readonly windowMilliseconds?: number;
  readonly maxAddresses?: number;
} = {}): RequestHandler => {
  const attempts = new Map<string, { count: number; resetAt: number }>();

  return (request, response, next) => {
    const now = Date.now();
    const address = request.ip || request.socket.remoteAddress || "unknown";
    let bucket = attempts.get(address);

    if (!bucket || bucket.resetAt <= now) {
      if (attempts.size >= maxAddresses) {
        for (const [key, value] of attempts) {
          if (value.resetAt <= now) attempts.delete(key);
        }
      }
      if (attempts.size >= maxAddresses) {
        response.setHeader(
          "Retry-After",
          String(Math.ceil(windowMilliseconds / 1000)),
        );
        next(
          new HttpError(
            429,
            "REVIEW_RATE_LIMITED",
            "Слишком много отправок. Попробуйте позже.",
          ),
        );
        return;
      }
      bucket = { count: 0, resetAt: now + windowMilliseconds };
      attempts.set(address, bucket);
    }

    if (bucket.count >= limit) {
      response.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))),
      );
      next(
        new HttpError(
          429,
          "REVIEW_RATE_LIMITED",
          "Слишком много отправок. Попробуйте позже.",
        ),
      );
      return;
    }

    bucket.count += 1;
    next();
  };
};

const setPrivateResponseHeaders = (
  _request: Parameters<RequestHandler>[0],
  response: Parameters<RequestHandler>[1],
  next: Parameters<RequestHandler>[2],
) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  next();
};

export const createPublicReviewsRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.use(setPrivateResponseHeaders);

  router.get("/", async (_request, response) => {
    const client = getProjectOperationsDatabase(database);
    const items = await client.workspacePublicReview.findMany({
      where: { status: "PUBLISHED", publicationConsent: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        displayName: true,
        reviewText: true,
        publishedAt: true,
      },
    });
    response.json({ items });
  });

  router.post(
    "/",
    createReviewRateLimiter(),
    validateRequest({ body: publicReviewBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof publicReviewBodySchema
      >;

      if (input.website) {
        response.status(202).json({ submitted: true });
        return;
      }

      const client = getProjectOperationsDatabase(database);
      await client.workspacePublicReview.create({
        data: {
          displayName: input.displayName,
          reviewText: input.reviewText,
          publicationConsent: true,
          publicationConsentAt: new Date(),
        },
        select: { id: true },
      });
      response.status(202).json({ submitted: true });
    },
  );

  return router;
};

export const createWorkspacePublicReviewsRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/public-reviews", async (_request, response) => {
    const client = getProjectOperationsDatabase(database);
    const items = await client.workspacePublicReview.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        displayName: true,
        reviewText: true,
        publicationConsent: true,
        publicationConsentAt: true,
        status: true,
        publishedAt: true,
        createdAt: true,
      },
    });
    response.json({ items });
  });

  router.patch(
    "/public-reviews/:reviewId",
    validateRequest({
      params: reviewParamsSchema,
      body: z.object({ status: reviewStatusSchema }).strict(),
    }),
    async (_request, response) => {
      const { reviewId } = response.locals.input.params as z.infer<
        typeof reviewParamsSchema
      >;
      const { status } = response.locals.input.body as {
        status: z.infer<typeof reviewStatusSchema>;
      };
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspacePublicReview.findUnique({
        where: { id: reviewId },
        select: { id: true, publicationConsent: true },
      });
      if (!existing) {
        throw new HttpError(404, "REVIEW_NOT_FOUND", "Отзыв не найден.");
      }
      if (status === "PUBLISHED" && !existing.publicationConsent) {
        throw new HttpError(
          400,
          "REVIEW_CONSENT_REQUIRED",
          "Нельзя опубликовать отзыв без согласия автора.",
        );
      }

      const item = await client.workspacePublicReview.update({
        where: { id: reviewId },
        data: {
          status,
          publishedAt: status === "PUBLISHED" ? new Date() : null,
        },
        select: {
          id: true,
          displayName: true,
          reviewText: true,
          publicationConsent: true,
          publicationConsentAt: true,
          status: true,
          publishedAt: true,
          createdAt: true,
        },
      });
      response.json({ item });
    },
  );

  return router;
};
