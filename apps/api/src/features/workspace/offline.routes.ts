import { Router } from "express";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";

export const createOfflineSnapshotRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.get("/offline-snapshot", async (_request, response) => {
    if (!database)
      throw new HttpError(503, "DATABASE_NOT_CONFIGURED", "Офлайн-копия пока недоступна.");
    const projects = await database.workspaceProject.findMany({
      where: { status: { not: "COMPLETED" } },
      select: {
        id: true,
        title: true,
        status: true,
        deadlineAt: true,
        updatedAt: true,
        tasks: {
          where: { status: { not: "DONE" } },
          select: { id: true, title: true, status: true, dueAt: true },
          orderBy: [{ dueAt: "asc" }, { updatedAt: "desc" }],
          take: 6,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
      take: 20,
    });
    response.json({ syncedAt: new Date().toISOString(), projects });
  });
  return router;
};
