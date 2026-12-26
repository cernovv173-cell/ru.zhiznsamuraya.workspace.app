import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const tokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/u);
const lookupSchema = z.object({ token: tokenSchema });
const responseSchema = z.object({
  token: tokenSchema,
  decision: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
  comment: z.string().trim().max(2000).default(""),
});
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const publicShareSelect = {
  id: true,
  title: true,
  details: true,
  status: true,
  shareExpiresAt: true,
  project: { select: { title: true } },
} as const;

export const createPublicApprovalRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  router.post(
    "/lookup",
    validateRequest({ body: lookupSchema }),
    async (_request, response) => {
      const { token } = response.locals.input.body as z.infer<
        typeof lookupSchema
      >;
      const approval = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectApproval.findFirst({
        where: {
          shareTokenHash: hashToken(token),
          status: "WAITING",
          shareExpiresAt: { gt: new Date() },
        },
        select: publicShareSelect,
      });
      if (!approval || !approval.shareExpiresAt) {
        throw new HttpError(
          410,
          "APPROVAL_LINK_EXPIRED",
          "Ссылка недействительна или срок её действия истёк.",
        );
      }
      response.json({
        approval: {
          title: approval.title,
          details: approval.details,
          projectTitle: approval.project.title,
          expiresAt: approval.shareExpiresAt,
        },
      });
    },
  );

  router.post(
    "/respond",
    validateRequest({ body: responseSchema }),
    async (_request, response) => {
      const { token, decision, comment } = response.locals.input
        .body as z.infer<typeof responseSchema>;
      const client = getProjectOperationsDatabase(database);
      const now = new Date();
      const result = await client.workspaceProjectApproval.updateMany({
        where: {
          shareTokenHash: hashToken(token),
          status: "WAITING",
          shareExpiresAt: { gt: now },
        },
        data: {
          status: decision,
          clientComment: comment,
          respondedAt: now,
          shareTokenHash: null,
          shareExpiresAt: null,
        },
      });
      if (result.count === 0) {
        throw new HttpError(
          410,
          "APPROVAL_LINK_EXPIRED",
          "Ссылка недействительна, уже использована или срок её действия истёк.",
        );
      }
      response.json({ submitted: true });
    },
  );

  return router;
};
