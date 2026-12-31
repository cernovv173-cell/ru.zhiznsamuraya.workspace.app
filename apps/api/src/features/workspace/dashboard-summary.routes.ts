import { Router } from "express";

import type { DatabaseClient } from "../../lib/database/database.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

export const createDashboardSummaryRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/dashboard-summary", async (_request, response) => {
    const client = getProjectOperationsDatabase(database);
    const [leadCount, clientStatuses, projectStatuses, servicePopularity] =
      await Promise.all([
        client.workspaceClient.count({ where: { status: "LEAD" } }),
        client.workspaceClient.groupBy({
          by: ["status"],
          _count: { _all: true },
        }),
        client.workspaceProject.groupBy({
          by: ["status"],
          _count: { _all: true },
        }),
        client.workspaceClientInteraction.groupBy({
          by: ["serviceTitleSnapshot"],
          where: { serviceTitleSnapshot: { not: null } },
          _count: { serviceTitleSnapshot: true },
          orderBy: { serviceTitleSnapshot: "asc" },
        }),
      ]);

    response.json({
      generatedAt: new Date().toISOString(),
      leadCount,
      clientsByStatus: Object.fromEntries(
        clientStatuses.map((item) => [item.status, item._count._all]),
      ),
      projectsByStatus: Object.fromEntries(
        projectStatuses.map((item) => [item.status, item._count._all]),
      ),
      servicePopularity: servicePopularity
        .map((item) => ({
          title: item.serviceTitleSnapshot,
          requests: item._count.serviceTitleSnapshot,
        }))
        .sort((left, right) => right.requests - left.requests)
        .slice(0, 5),
    });
  });

  return router;
};
