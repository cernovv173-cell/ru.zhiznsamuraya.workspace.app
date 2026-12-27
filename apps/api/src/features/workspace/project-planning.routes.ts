import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const projectParamsSchema = z.object({ projectId: z.uuid() });
const stageParamsSchema = z.object({ projectId: z.uuid(), stageId: z.uuid() });
const estimateItemParamsSchema = z.object({
  projectId: z.uuid(),
  itemId: z.uuid(),
});
const isoDateSchema = z
  .string()
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Введите корректную дату.",
  );
const amountSchema = z.string().regex(/^\d{1,16}$/u, "Проверьте сумму.");
const stageInputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  amountKopecks: amountSchema,
  dueAt: isoDateSchema,
});
const stageUpdateSchema = stageInputSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0);
const receiveStageSchema = z.object({ paidAt: isoDateSchema });
const estimateItemInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  amountKopecks: amountSchema,
});
const estimateItemUpdateSchema = estimateItemInputSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0);

const stageSelect = {
  id: true,
  projectId: true,
  title: true,
  amountKopecks: true,
  dueAt: true,
  paymentId: true,
  createdAt: true,
  updatedAt: true,
  payment: { select: { id: true, paidAt: true } },
} as const;
const estimateItemSelect = {
  id: true,
  projectId: true,
  title: true,
  amountKopecks: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} as const;

const parseAmount = (value: string) => {
  const amount = BigInt(value);
  if (amount <= 0n)
    throw new HttpError(
      400,
      "INVALID_AMOUNT",
      "Сумма должна быть больше нуля.",
    );
  return amount;
};

const serializeStage = <T extends { amountKopecks: bigint }>(stage: T) => ({
  ...stage,
  amountKopecks: stage.amountKopecks.toString(),
});

const serializeEstimateItem = <T extends { amountKopecks: bigint }>(
  item: T,
) => ({ ...item, amountKopecks: item.amountKopecks.toString() });

export const createProjectPlanningRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/payment-stages",
    validateRequest({ params: projectParamsSchema, body: stageInputSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof stageInputSchema
      >;
      const stage = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectPaymentStage.create({
        data: {
          projectId,
          title: input.title,
          amountKopecks: parseAmount(input.amountKopecks),
          dueAt: new Date(input.dueAt),
        },
        select: stageSelect,
      });
      response.status(201).json({ paymentStage: serializeStage(stage) });
    },
  );

  router.patch(
    "/projects/:projectId/payment-stages/:stageId",
    validateRequest({ params: stageParamsSchema, body: stageUpdateSchema }),
    async (_request, response) => {
      const { projectId, stageId } = response.locals.input.params as z.infer<
        typeof stageParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof stageUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectPaymentStage.findFirst({
        where: { id: stageId, projectId },
        select: { id: true, paymentId: true },
      });
      if (!existing)
        throw new HttpError(404, "PAYMENT_STAGE_NOT_FOUND", "Этап не найден.");
      if (existing.paymentId)
        throw new HttpError(
          409,
          "PAYMENT_STAGE_ALREADY_RECEIVED",
          "Полученный этап нельзя менять — фактическая оплата уже записана.",
        );
      const stage = await client.workspaceProjectPaymentStage.update({
        where: { id: stageId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.amountKopecks !== undefined
            ? { amountKopecks: parseAmount(input.amountKopecks) }
            : {}),
          ...(input.dueAt !== undefined
            ? { dueAt: new Date(input.dueAt) }
            : {}),
        },
        select: stageSelect,
      });
      response.json({ paymentStage: serializeStage(stage) });
    },
  );

  router.post(
    "/projects/:projectId/payment-stages/:stageId/receive",
    validateRequest({ params: stageParamsSchema, body: receiveStageSchema }),
    async (_request, response) => {
      const { projectId, stageId } = response.locals.input.params as z.infer<
        typeof stageParamsSchema
      >;
      const { paidAt } = response.locals.input.body as z.infer<
        typeof receiveStageSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const stage = await client.$transaction(async (transaction) => {
        const current =
          await transaction.workspaceProjectPaymentStage.findFirst({
            where: { id: stageId, projectId },
            select: {
              id: true,
              title: true,
              amountKopecks: true,
              paymentId: true,
            },
          });
        if (!current)
          throw new HttpError(
            404,
            "PAYMENT_STAGE_NOT_FOUND",
            "Этап не найден.",
          );
        if (current.paymentId)
          throw new HttpError(
            409,
            "PAYMENT_STAGE_ALREADY_RECEIVED",
            "Этот этап уже отмечен как полученный.",
          );

        const payment = await transaction.workspacePayment.create({
          data: {
            projectId,
            amountKopecks: current.amountKopecks,
            kind: "PARTIAL",
            paidAt: new Date(paidAt),
            note: `Этап оплаты: ${current.title}`.slice(0, 500),
          },
          select: { id: true },
        });
        const linked =
          await transaction.workspaceProjectPaymentStage.updateMany({
            where: { id: stageId, projectId, paymentId: null },
            data: { paymentId: payment.id },
          });
        if (linked.count === 0)
          throw new HttpError(
            409,
            "PAYMENT_STAGE_ALREADY_RECEIVED",
            "Этот этап уже отмечен как полученный.",
          );
        return transaction.workspaceProjectPaymentStage.findFirst({
          where: { id: stageId, projectId },
          select: stageSelect,
        });
      });
      if (!stage)
        throw new HttpError(404, "PAYMENT_STAGE_NOT_FOUND", "Этап не найден.");
      response.json({ paymentStage: serializeStage(stage) });
    },
  );

  router.delete(
    "/projects/:projectId/payment-stages/:stageId",
    validateRequest({ params: stageParamsSchema }),
    async (_request, response) => {
      const { projectId, stageId } = response.locals.input.params as z.infer<
        typeof stageParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const stage = await client.workspaceProjectPaymentStage.findFirst({
        where: { id: stageId, projectId },
        select: { id: true, paymentId: true },
      });
      if (!stage)
        throw new HttpError(404, "PAYMENT_STAGE_NOT_FOUND", "Этап не найден.");
      if (stage.paymentId)
        throw new HttpError(
          409,
          "PAYMENT_STAGE_ALREADY_RECEIVED",
          "Полученный этап нельзя удалить — фактическая оплата сохранена в истории.",
        );
      await client.workspaceProjectPaymentStage.delete({
        where: { id: stageId },
      });
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/estimate-items",
    validateRequest({
      params: projectParamsSchema,
      body: estimateItemInputSchema,
    }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof estimateItemInputSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const lastItem = await client.workspaceProjectEstimateItem.findFirst({
        where: { projectId },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const item = await client.workspaceProjectEstimateItem.create({
        data: {
          projectId,
          title: input.title,
          amountKopecks: parseAmount(input.amountKopecks),
          position: (lastItem?.position ?? -1) + 1,
        },
        select: estimateItemSelect,
      });
      response.status(201).json({ estimateItem: serializeEstimateItem(item) });
    },
  );

  router.patch(
    "/projects/:projectId/estimate-items/:itemId",
    validateRequest({
      params: estimateItemParamsSchema,
      body: estimateItemUpdateSchema,
    }),
    async (_request, response) => {
      const { projectId, itemId } = response.locals.input.params as z.infer<
        typeof estimateItemParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof estimateItemUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const exists = await client.workspaceProjectEstimateItem.findFirst({
        where: { id: itemId, projectId },
        select: { id: true },
      });
      if (!exists)
        throw new HttpError(
          404,
          "ESTIMATE_ITEM_NOT_FOUND",
          "Строка сметы не найдена.",
        );
      const item = await client.workspaceProjectEstimateItem.update({
        where: { id: itemId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.amountKopecks !== undefined
            ? { amountKopecks: parseAmount(input.amountKopecks) }
            : {}),
        },
        select: estimateItemSelect,
      });
      response.json({ estimateItem: serializeEstimateItem(item) });
    },
  );

  router.delete(
    "/projects/:projectId/estimate-items/:itemId",
    validateRequest({ params: estimateItemParamsSchema }),
    async (_request, response) => {
      const { projectId, itemId } = response.locals.input.params as z.infer<
        typeof estimateItemParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const deleted = await client.workspaceProjectEstimateItem.deleteMany({
        where: { id: itemId, projectId },
      });
      if (deleted.count === 0)
        throw new HttpError(
          404,
          "ESTIMATE_ITEM_NOT_FOUND",
          "Строка сметы не найдена.",
        );
      response.status(204).end();
    },
  );

  return router;
};
