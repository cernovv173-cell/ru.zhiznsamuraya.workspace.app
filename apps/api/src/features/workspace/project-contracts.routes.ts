import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import {
  getProjectOperationsDatabase,
  requireProject,
  requireProjectRecord,
  serializeOptionalKopecks,
} from "./project-operations.shared.js";

const isoDateSchema = z
  .string()
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Введите корректную дату.",
  );
const amountValueSchema = z
  .string()
  .regex(/^\d{1,16}$/u, "Укажите сумму в копейках или оставьте поле пустым.")
  .nullable();
const amountSchema = amountValueSchema.default(null);
const projectParamsSchema = z.object({ projectId: z.uuid() });

const changeStatusSchema = z.enum(["NEW", "AGREED", "DECLINED", "COMPLETED"]);
const changeParamsSchema = z.object({
  projectId: z.uuid(),
  changeRequestId: z.uuid(),
});
const changeBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(3000).default(""),
  status: changeStatusSchema.default("NEW"),
  extraCostKopecks: amountSchema,
  extraDays: z.number().int().min(0).max(3650).default(0),
});
const changeUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(3000).optional(),
    status: changeStatusSchema.optional(),
    extraCostKopecks: amountValueSchema.optional(),
    extraDays: z.number().int().min(0).max(3650).optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );
const changeSelect = {
  id: true,
  projectId: true,
  title: true,
  description: true,
  status: true,
  extraCostKopecks: true,
  extraDays: true,
  createdAt: true,
  updatedAt: true,
} as const;

const renewalTypeSchema = z.enum(["DOMAIN", "HOSTING", "SSL", "OTHER"]);
const renewalParamsSchema = z.object({
  projectId: z.uuid(),
  renewalId: z.uuid(),
});
const renewalBodySchema = z.object({
  type: renewalTypeSchema,
  title: z.string().trim().min(1).max(160),
  provider: z.string().trim().max(160).default(""),
  renewalAt: isoDateSchema,
  amountKopecks: amountSchema,
  notes: z.string().trim().max(2000).default(""),
});
const renewalUpdateSchema = z
  .object({
    type: renewalTypeSchema.optional(),
    title: z.string().trim().min(1).max(160).optional(),
    provider: z.string().trim().max(160).optional(),
    renewalAt: isoDateSchema.optional(),
    amountKopecks: amountValueSchema.optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );
const renewalSelect = {
  id: true,
  projectId: true,
  type: true,
  title: true,
  provider: true,
  renewalAt: true,
  amountKopecks: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const;

const asBigInt = (value: string | null | undefined) =>
  value === undefined ? undefined : value === null ? null : BigInt(value);

export const createProjectContractsRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/change-requests",
    validateRequest({ params: projectParamsSchema, body: changeBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof changeBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      await requireProject(client, projectId);
      const changeRequest = await client.workspaceProjectChangeRequest.create({
        data: {
          ...input,
          projectId,
          extraCostKopecks: asBigInt(input.extraCostKopecks),
        },
        select: changeSelect,
      });
      response.status(201).json({
        changeRequest: serializeOptionalKopecks(
          changeRequest,
          "extraCostKopecks",
        ),
      });
    },
  );

  router.patch(
    "/projects/:projectId/change-requests/:changeRequestId",
    validateRequest({
      params: changeParamsSchema,
      body: changeUpdateSchema,
    }),
    async (_request, response) => {
      const { projectId, changeRequestId } = response.locals.input
        .params as z.infer<typeof changeParamsSchema>;
      const input = response.locals.input.body as z.infer<
        typeof changeUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectChangeRequest.findFirst({
        where: { id: changeRequestId, projectId },
        select: { id: true },
      });
      await requireProjectRecord(
        Promise.resolve(existing),
        "CHANGE_REQUEST_NOT_FOUND",
        "Запрос на изменение не найден.",
      );
      const { extraCostKopecks, ...changeFields } = input;
      const changeRequest = await client.workspaceProjectChangeRequest.update({
        where: { id: changeRequestId },
        data: {
          ...changeFields,
          ...(extraCostKopecks === undefined
            ? {}
            : { extraCostKopecks: asBigInt(extraCostKopecks) }),
        },
        select: changeSelect,
      });
      response.json({
        changeRequest: serializeOptionalKopecks(
          changeRequest,
          "extraCostKopecks",
        ),
      });
    },
  );

  router.delete(
    "/projects/:projectId/change-requests/:changeRequestId",
    validateRequest({ params: changeParamsSchema }),
    async (_request, response) => {
      const { projectId, changeRequestId } = response.locals.input
        .params as z.infer<typeof changeParamsSchema>;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectChangeRequest.deleteMany({
        where: { id: changeRequestId, projectId },
      });
      await requireProjectRecord(
        Promise.resolve(result.count > 0),
        "CHANGE_REQUEST_NOT_FOUND",
        "Запрос на изменение не найден.",
      );
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/renewals",
    validateRequest({ params: projectParamsSchema, body: renewalBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof renewalBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      await requireProject(client, projectId);
      const renewal = await client.workspaceProjectRenewal.create({
        data: {
          ...input,
          projectId,
          renewalAt: new Date(input.renewalAt),
          amountKopecks: asBigInt(input.amountKopecks),
        },
        select: renewalSelect,
      });
      response.status(201).json({
        renewal: serializeOptionalKopecks(renewal, "amountKopecks"),
      });
    },
  );

  router.patch(
    "/projects/:projectId/renewals/:renewalId",
    validateRequest({ params: renewalParamsSchema, body: renewalUpdateSchema }),
    async (_request, response) => {
      const { projectId, renewalId } = response.locals.input.params as z.infer<
        typeof renewalParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof renewalUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectRenewal.findFirst({
        where: { id: renewalId, projectId },
        select: { id: true },
      });
      await requireProjectRecord(
        Promise.resolve(existing),
        "RENEWAL_NOT_FOUND",
        "Срок продления не найден.",
      );
      const { renewalAt, amountKopecks, ...renewalFields } = input;
      const renewal = await client.workspaceProjectRenewal.update({
        where: { id: renewalId },
        data: {
          ...renewalFields,
          ...(renewalAt === undefined
            ? {}
            : { renewalAt: new Date(renewalAt) }),
          ...(amountKopecks === undefined
            ? {}
            : { amountKopecks: asBigInt(amountKopecks) }),
        },
        select: renewalSelect,
      });
      response.json({
        renewal: serializeOptionalKopecks(renewal, "amountKopecks"),
      });
    },
  );

  router.delete(
    "/projects/:projectId/renewals/:renewalId",
    validateRequest({ params: renewalParamsSchema }),
    async (_request, response) => {
      const { projectId, renewalId } = response.locals.input.params as z.infer<
        typeof renewalParamsSchema
      >;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectRenewal.deleteMany({
        where: { id: renewalId, projectId },
      });
      await requireProjectRecord(
        Promise.resolve(result.count > 0),
        "RENEWAL_NOT_FOUND",
        "Срок продления не найден.",
      );
      response.status(204).end();
    },
  );

  return router;
};
