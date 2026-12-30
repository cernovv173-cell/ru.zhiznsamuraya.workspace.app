import { type RequestHandler, Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const projectParamsSchema = z.object({ projectId: z.uuid() });
const createLinkSchema = z.object({
  expiresInDays: z.number().int().min(1).max(30).default(7),
});
const lookupSchema = z.object({
  token: z
    .string()
    .min(32)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/u),
});
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const addPublicSecurityHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  next();
};

export const createOrderTrackingAdminRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/order-tracking",
    validateRequest({ params: projectParamsSchema, body: createLinkSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const { expiresInDays } = response.locals.input.body as z.infer<
        typeof createLinkSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(
        Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
      );
      await client.workspaceOrderTrackingLink.create({
        data: {
          projectId,
          tokenHash: hashToken(token),
          expiresAt,
        },
        select: { id: true },
      });
      response.setHeader("Cache-Control", "no-store");
      response.status(201).json({ token, expiresAt });
    },
  );

  return router;
};

export const createPublicOrderTrackingRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.use(addPublicSecurityHeaders);

  router.post(
    "/lookup",
    validateRequest({ body: lookupSchema }),
    async (_request, response) => {
      const { token } = response.locals.input.body as z.infer<
        typeof lookupSchema
      >;
      const link = await getProjectOperationsDatabase(
        database,
      ).workspaceOrderTrackingLink.findFirst({
        where: {
          tokenHash: hashToken(token),
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: {
          expiresAt: true,
          project: {
            select: {
              status: true,
              updatedAt: true,
            },
          },
        },
      });
      if (!link) {
        throw new HttpError(
          410,
          "ORDER_TRACKING_LINK_INVALID",
          "Ссылка недействительна или срок её действия истёк.",
        );
      }

      response.json({
        status: link.project.status,
        updatedAt: link.project.updatedAt,
        expiresAt: link.expiresAt,
      });
    },
  );

  return router;
};
