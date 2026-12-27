import { Router } from "express";

import type { DatabaseClient } from "../../lib/database/database.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const publicItemSelect = {
  title: true,
  category: true,
  description: true,
  priceKopecks: true,
  estimatedTime: true,
} as const;

export const createPublicServicePricesRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.get("/", async (_request, response) => {
    const items = await getProjectOperationsDatabase(
      database,
    ).workspaceServicePriceItem.findMany({
      where: { active: true },
      select: publicItemSelect,
      orderBy: [{ position: "asc" }, { category: "asc" }, { title: "asc" }],
    });

    response.json({
      items: items.map((item) => ({
        title: item.title,
        category: item.category,
        description: item.description,
        priceKopecks: item.priceKopecks.toString(),
        estimatedTime: item.estimatedTime,
      })),
    });
  });

  return router;
};
