import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const paramsSchema = z.object({ projectId: z.uuid(), approvalId: z.uuid() });
const createShareSchema = z.object({
  expiresInDays: z.number().int().min(1).max(30).default(7),
});
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const createProjectApprovalsShareRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/approvals/:approvalId/share",
    validateRequest({ params: paramsSchema, body: createShareSchema }),
    async (_request, response) => {
      const { projectId, approvalId } = response.locals.input.params as z.infer<
        typeof paramsSchema
      >;
      const { expiresInDays } = response.locals.input.body as z.infer<
        typeof createShareSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const approval = await client.workspaceProjectApproval.findFirst({
        where: { id: approvalId, projectId },
        select: { id: true, status: true },
      });
      if (!approval)
        throw new HttpError(
          404,
          "APPROVAL_NOT_FOUND",
          "Согласование не найдено.",
        );
      if (approval.status !== "WAITING") {
        throw new HttpError(
          409,
          "APPROVAL_NOT_WAITING",
          "Сначала переведите согласование в статус «Ждём ответа».",
        );
      }

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(
        Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
      );
      const updated = await client.workspaceProjectApproval.updateMany({
        where: { id: approvalId, projectId, status: "WAITING" },
        data: { shareTokenHash: hashToken(token), shareExpiresAt: expiresAt },
      });
      if (updated.count === 0) {
        throw new HttpError(
          409,
          "APPROVAL_NOT_WAITING",
          "Согласование уже изменилось. Обновите страницу и попробуйте снова.",
        );
      }
      response.setHeader("Cache-Control", "no-store");
      response.status(201).json({ token, expiresAt });
    },
  );

  router.delete(
    "/projects/:projectId/approvals/:approvalId/share",
    validateRequest({ params: paramsSchema }),
    async (_request, response) => {
      const { projectId, approvalId } = response.locals.input.params as z.infer<
        typeof paramsSchema
      >;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectApproval.updateMany({
        where: { id: approvalId, projectId },
        data: { shareTokenHash: null, shareExpiresAt: null },
      });
      if (result.count === 0)
        throw new HttpError(
          404,
          "APPROVAL_NOT_FOUND",
          "Согласование не найдено.",
        );
      response.status(204).end();
    },
  );

  return router;
};
