import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const paramsSchema = z.object({ projectId: z.uuid(), stageId: z.uuid() });
const bodySchema = z.object({ status: z.enum(["TODO", "IN_PROGRESS", "DONE"]) });

export const createProjectStagesRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.patch(
    "/projects/:projectId/stages/:stageId",
    validateRequest({ params: paramsSchema, body: bodySchema }),
    async (_request, response) => {
      const { projectId, stageId } = response.locals.input.params as z.infer<
        typeof paramsSchema
      >;
      const { status } = response.locals.input.body as z.infer<
        typeof bodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      const current = await client.workspaceProjectStage.findFirst({
        where: { id: stageId, projectId },
        select: { id: true },
      });
      if (!current)
        throw new HttpError(404, "PROJECT_STAGE_NOT_FOUND", "Этап проекта не найден.");
      const stage = await client.workspaceProjectStage.update({
        where: { id: stageId },
        data: { status },
        select: {
          id: true,
          projectId: true,
          title: true,
          position: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      response.json({ stage });
    },
  );

  return router;
};
