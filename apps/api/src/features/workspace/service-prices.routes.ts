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
const itemFields = {
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).default("Сайты на шаблоне"),
  description: z.string().trim().max(2000).default(""),
  priceKopecks: priceKopecksSchema,
  promotionPriceKopecks: priceKopecksSchema.nullable().default(null),
  promotionEndsOn: z.iso.date().nullable().default(null),
  estimatedTime: z.string().trim().max(80).default(""),
  active: z.boolean().default(true),
  position: z.number().int().min(0).max(10000).default(0),
};
const addPromotionPairIssue = (
  input: {
    promotionPriceKopecks?: string | null;
    promotionEndsOn?: string | null;
  },
  context: z.RefinementCtx,
) => {
  const hasPrice = input.promotionPriceKopecks !== undefined;
  const hasEndDate = input.promotionEndsOn !== undefined;
  const hasMismatchedEmptyValues =
    hasPrice &&
    hasEndDate &&
    (input.promotionPriceKopecks === null) !== (input.promotionEndsOn === null);
  if (hasPrice !== hasEndDate || hasMismatchedEmptyValues) {
    context.addIssue({
      code: "custom",
      message:
        "Укажите и акционную цену, и дату окончания акции — либо очистите оба поля.",
      path: ["promotionEndsOn"],
    });
  }
};
const itemBodySchema = z.object(itemFields).superRefine((input, context) => {
  if (
    (input.promotionPriceKopecks === null) !==
    (input.promotionEndsOn === null)
  ) {
    context.addIssue({
      code: "custom",
      message:
        "Укажите и акционную цену, и дату окончания акции — либо очистите оба поля.",
      path: ["promotionEndsOn"],
    });
  }
});
const itemUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(2000).optional(),
    priceKopecks: priceKopecksSchema.optional(),
    promotionPriceKopecks: priceKopecksSchema.nullable().optional(),
    promotionEndsOn: z.iso.date().nullable().optional(),
    estimatedTime: z.string().trim().max(80).optional(),
    active: z.boolean().optional(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .superRefine((input, context) => {
    if (Object.keys(input).length === 0) {
      context.addIssue({
        code: "custom",
        message: "Укажите поле для изменения.",
      });
    }
    addPromotionPairIssue(input, context);
  });

const itemSelect = {
  id: true,
  title: true,
  category: true,
  description: true,
  priceKopecks: true,
  promotionPriceKopecks: true,
  promotionEndsOn: true,
  estimatedTime: true,
  active: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} as const;

const serializeItem = <
  T extends {
    priceKopecks: bigint;
    promotionPriceKopecks: bigint | null;
    promotionEndsOn: Date | null;
  },
>(
  item: T,
) => ({
  ...item,
  priceKopecks: item.priceKopecks.toString(),
  promotionPriceKopecks: item.promotionPriceKopecks?.toString() ?? null,
  promotionEndsOn: item.promotionEndsOn?.toISOString().slice(0, 10) ?? null,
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
      if (
        input.promotionPriceKopecks !== null &&
        BigInt(input.promotionPriceKopecks) >= BigInt(input.priceKopecks)
      ) {
        throw new HttpError(
          400,
          "INVALID_PROMOTION_PRICE",
          "Акционная цена должна быть ниже обычной.",
        );
      }
      const {
        priceKopecks,
        promotionPriceKopecks,
        promotionEndsOn,
        ...itemInput
      } = input;
      const item = await getProjectOperationsDatabase(
        database,
      ).workspaceServicePriceItem.create({
        data: {
          ...itemInput,
          priceKopecks: BigInt(priceKopecks),
          promotionPriceKopecks:
            promotionPriceKopecks === null
              ? null
              : BigInt(promotionPriceKopecks),
          promotionEndsOn:
            promotionEndsOn === null
              ? null
              : new Date(`${promotionEndsOn}T00:00:00.000Z`),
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
      const {
        priceKopecks,
        promotionPriceKopecks,
        promotionEndsOn,
        ...itemInput
      } = input;
      const databaseClient = getProjectOperationsDatabase(database);
      try {
        const current =
          await databaseClient.workspaceServicePriceItem.findUnique({
            where: { id: itemId },
            select: {
              priceKopecks: true,
              promotionPriceKopecks: true,
            },
          });
        if (!current) {
          next(
            new HttpError(404, "PRICE_ITEM_NOT_FOUND", "Услуга не найдена."),
          );
          return;
        }
        const finalPrice =
          priceKopecks === undefined
            ? current.priceKopecks
            : BigInt(priceKopecks);
        const finalPromotionPrice =
          promotionPriceKopecks === undefined
            ? current.promotionPriceKopecks
            : promotionPriceKopecks === null
              ? null
              : BigInt(promotionPriceKopecks);
        if (finalPromotionPrice !== null && finalPromotionPrice >= finalPrice) {
          next(
            new HttpError(
              400,
              "INVALID_PROMOTION_PRICE",
              "Акционная цена должна быть ниже обычной.",
            ),
          );
          return;
        }
        const item = await databaseClient.workspaceServicePriceItem.update({
          where: { id: itemId },
          data: {
            ...itemInput,
            ...(priceKopecks === undefined
              ? {}
              : { priceKopecks: BigInt(priceKopecks) }),
            ...(promotionPriceKopecks === undefined
              ? {}
              : {
                  promotionPriceKopecks:
                    promotionPriceKopecks === null
                      ? null
                      : BigInt(promotionPriceKopecks),
                }),
            ...(promotionEndsOn === undefined
              ? {}
              : {
                  promotionEndsOn:
                    promotionEndsOn === null
                      ? null
                      : new Date(`${promotionEndsOn}T00:00:00.000Z`),
                }),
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
