import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const settingKey = "workspace-promotions";

const promotionSchema = z.object({
  id: z.uuid(),
  dateLabel: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  conditions: z.string().trim().min(1).max(2000),
  active: z.boolean(),
});

const promotionsSchema = z
  .array(promotionSchema)
  .max(50)
  .superRefine((promotions, context) => {
    const ids = new Set<string>();
    for (const [index, promotion] of promotions.entries()) {
      if (ids.has(promotion.id)) {
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Идентификаторы акций должны быть уникальными.",
        });
      }
      ids.add(promotion.id);
    }
  });

const updateBodySchema = z.object({ promotions: promotionsSchema });

type WorkspacePromotion = z.infer<typeof promotionSchema>;

export const defaultWorkspacePromotions: WorkspacePromotion[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    dateLabel: "К 25 января",
    title: "Идея в сайт",
    conditions:
      "Бесплатный прототип главной страницы при заказе до конца января.",
    active: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    dateLabel: "К 23 февраля",
    title: "Сайт под ключ, поддержка в подарок",
    conditions:
      "Месяц технической поддержки в подарок после запуска сайта под ключ.",
    active: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    dateLabel: "К 8 марта",
    title: "Весеннее обновление сайта",
    conditions:
      "Скидка 15% на редизайн или обновление сайта при обращении до 15 марта.",
    active: true,
  },
];

const readPromotions = async (database?: DatabaseClient) => {
  const setting = await getProjectOperationsDatabase(
    database,
  ).appSetting.findUnique({
    where: { key: settingKey },
    select: { value: true, updatedAt: true },
  });
  if (!setting)
    return { promotions: defaultWorkspacePromotions, updatedAt: null };

  const parsed = promotionsSchema.safeParse(setting.value);
  if (!parsed.success) {
    throw new HttpError(
      500,
      "INVALID_STORED_PROMOTIONS",
      "Не удалось прочитать список акций.",
    );
  }
  return {
    promotions: parsed.data,
    updatedAt: setting.updatedAt.toISOString(),
  };
};

export const createWorkspacePromotionsRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/promotions", async (_request, response) => {
    response.json(await readPromotions(database));
  });

  router.put(
    "/promotions",
    validateRequest({ body: updateBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof updateBodySchema
      >;
      const setting = await getProjectOperationsDatabase(
        database,
      ).appSetting.upsert({
        where: { key: settingKey },
        create: { key: settingKey, value: input.promotions },
        update: { value: input.promotions },
        select: { value: true, updatedAt: true },
      });
      const parsed = promotionsSchema.safeParse(setting.value);
      if (!parsed.success) {
        throw new HttpError(
          500,
          "INVALID_STORED_PROMOTIONS",
          "Не удалось сохранить список акций.",
        );
      }
      response.json({
        promotions: parsed.data,
        updatedAt: setting.updatedAt.toISOString(),
      });
    },
  );

  return router;
};
