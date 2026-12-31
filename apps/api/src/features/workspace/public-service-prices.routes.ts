import { Router } from "express";

import type { DatabaseClient } from "../../lib/database/database.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const publicItemSelect = {
  id: true,
  title: true,
  category: true,
  description: true,
  priceKopecks: true,
  promotionPriceKopecks: true,
  promotionEndsOn: true,
  estimatedTime: true,
} as const;

const moscowDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

export const isPromotionActive = (
  promotionEndsOn: Date | null,
  now = new Date(),
) =>
  promotionEndsOn !== null &&
  promotionEndsOn.toISOString().slice(0, 10) >= moscowDateKey(now);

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
      items: items.map((item) => {
        const promotionActive =
          item.promotionPriceKopecks !== null &&
          isPromotionActive(item.promotionEndsOn);
        return {
          id: item.id,
          title: item.title,
          category: item.category,
          description: item.description,
          priceKopecks: item.priceKopecks.toString(),
          promotionPriceKopecks: promotionActive
            ? item.promotionPriceKopecks!.toString()
            : null,
          promotionEndsOn: promotionActive
            ? (item.promotionEndsOn?.toISOString().slice(0, 10) ?? null)
            : null,
          estimatedTime: item.estimatedTime,
        };
      }),
    });
  });

  return router;
};
