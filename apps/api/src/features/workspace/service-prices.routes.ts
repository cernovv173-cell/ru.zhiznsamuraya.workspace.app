import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const itemParamsSchema = z.object({ itemId: z.uuid() });
const priceKopecksSchema = z
  .string()
  .regex(/^[1-9]\d{0,15}$/u, "Укажите положительную цену в копейках.");
const itemBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).default("Сайты на шаблоне"),
  description: z.string().trim().max(2000).default(""),
  priceKopecks: priceKopecksSchema,
  estimatedTime: z.string().trim().max(80).default(""),
  active: z.boolean().default(true),
  position: z.number().int().min(0).max(10000).default(0),
});
const itemUpdateSchema = itemBodySchema
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );

const itemSelect = {
  id: true,
  title: true,
  category: true,
  description: true,
  priceKopecks: true,
  estimatedTime: true,
  active: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} as const;

const serializeItem = <T extends { priceKopecks: bigint }>(item: T) => ({
  ...item,
  priceKopecks: item.priceKopecks.toString(),
});

const isMissingRecord = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2025";

export const createServicePricesRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/service-prices", async (_request, response) => {
    const items = await getProjectOperationsDatabase(
      database,
    ).workspaceServicePriceItem.findMany({
      select: itemSelect,
      orderBy: [
        { active: "desc" },
        { position: "asc" },
        { category: "asc" },
        { title: "asc" },
      ],
    });
    response.json({ items: items.map(serializeItem) });
  });

  router.post(
    "/service-prices",
    validateRequest({ body: itemBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof itemBodySchema
      >;
      const item = await getProjectOperationsDatabase(
        database,
      ).workspaceServicePriceItem.create({
        data: {
          ...input,
          priceKopecks: BigInt(input.priceKopecks),
        },
        select: itemSelect,
      });
      response.status(201).json({ item: serializeItem(item) });
    },
  );

  router.patch(
    "/service-prices/:itemId",
    validateRequest({ params: itemParamsSchema, body: itemUpdateSchema }),
    async (_request, response, next) => {
      const { itemId } = response.locals.input.params as z.infer<
        typeof itemParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof itemUpdateSchema
      >;
      const { priceKopecks, ...itemInput } = input;
      try {
        const item = await getProjectOperationsDatabase(
          database,
        ).workspaceServicePriceItem.update({
          where: { id: itemId },
          data: {
            ...itemInput,
            ...(priceKopecks === undefined
              ? {}
              : { priceKopecks: BigInt(priceKopecks) }),
          },
          select: itemSelect,
        });
        response.json({ item: serializeItem(item) });
      } catch (error) {
        if (isMissingRecord(error)) {
          next(
            new HttpError(404, "PRICE_ITEM_NOT_FOUND", "Услуга не найдена."),
          );
          return;
        }
        next(error);
      }
    },
  );

  return router;
};
