import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import {
  getProjectOperationsDatabase,
  requireProject,
  requireProjectRecord,
} from "./project-operations.shared.js";

const isoDateSchema = z
  .string()
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Введите корректную дату.",
  );
const projectParamsSchema = z.object({ projectId: z.uuid() });
const taskStatusSchema = z.enum([
  "TODO",
  "IN_PROGRESS",
  "WAITING_CLIENT",
  "DONE",
]);
const taskPrioritySchema = z.enum(["LOW", "NORMAL", "HIGH"]);
const taskParamsSchema = z.object({ projectId: z.uuid(), taskId: z.uuid() });
const taskBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(""),
  status: taskStatusSchema.default("TODO"),
  priority: taskPrioritySchema.default("NORMAL"),
  dueAt: isoDateSchema.nullable().default(null),
});
const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueAt: isoDateSchema.nullable().optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );
const taskSelect = {
  id: true,
  projectId: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const approvalStatusSchema = z.enum([
  "DRAFT",
  "WAITING",
  "APPROVED",
  "CHANGES_REQUESTED",
]);
const approvalParamsSchema = z.object({
  projectId: z.uuid(),
  approvalId: z.uuid(),
});
const approvalBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  details: z.string().trim().max(2000).default(""),
  status: approvalStatusSchema.default("DRAFT"),
  clientComment: z.string().trim().max(2000).default(""),
});
const approvalUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    details: z.string().trim().max(2000).optional(),
    status: approvalStatusSchema.optional(),
    clientComment: z.string().trim().max(2000).optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );
const approvalSelect = {
  id: true,
  projectId: true,
  title: true,
  details: true,
  status: true,
  clientComment: true,
  sentAt: true,
  respondedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const materialStatusSchema = z.enum(["WAITING", "RECEIVED"]);
const materialParamsSchema = z.object({
  projectId: z.uuid(),
  materialId: z.uuid(),
});
const materialBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  details: z.string().trim().max(2000).default(""),
  status: materialStatusSchema.default("WAITING"),
  dueAt: isoDateSchema.nullable().default(null),
});
const materialUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    details: z.string().trim().max(2000).optional(),
    status: materialStatusSchema.optional(),
    dueAt: isoDateSchema.nullable().optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите поле для изменения.",
  );
const materialSelect = {
  id: true,
  projectId: true,
  title: true,
  details: true,
  status: true,
  requestedAt: true,
  dueAt: true,
  receivedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const dateValue = (value: string | null | undefined) =>
  value === undefined ? undefined : value === null ? null : new Date(value);

export const createProjectWorkflowRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.post(
    "/projects/:projectId/tasks",
    validateRequest({ params: projectParamsSchema, body: taskBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof taskBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      await requireProject(client, projectId);
      const now = new Date();
      const task = await client.workspaceProjectTask.create({
        data: {
          projectId,
          ...input,
          dueAt: dateValue(input.dueAt),
          completedAt: input.status === "DONE" ? now : null,
        },
        select: taskSelect,
      });
      response.status(201).json({ task });
    },
  );

  router.patch(
    "/projects/:projectId/tasks/:taskId",
    validateRequest({ params: taskParamsSchema, body: taskUpdateSchema }),
    async (_request, response) => {
      const { projectId, taskId } = response.locals.input.params as z.infer<
        typeof taskParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof taskUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectTask.findFirst({
        where: { id: taskId, projectId },
        select: { id: true, status: true },
      });
      await requireProjectRecord(
        Promise.resolve(existing),
        "TASK_NOT_FOUND",
        "Задача не найдена.",
      );
      const data = {
        ...input,
        ...(input.dueAt === undefined ? {} : { dueAt: dateValue(input.dueAt) }),
        ...(input.status === undefined || input.status === existing?.status
          ? {}
          : {
              completedAt: input.status === "DONE" ? new Date() : null,
            }),
      };
      const task = await client.workspaceProjectTask.update({
        where: { id: taskId },
        data,
        select: taskSelect,
      });
      response.json({ task });
    },
  );

  router.delete(
    "/projects/:projectId/tasks/:taskId",
    validateRequest({ params: taskParamsSchema }),
    async (_request, response) => {
      const { projectId, taskId } = response.locals.input.params as z.infer<
        typeof taskParamsSchema
      >;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectTask.deleteMany({ where: { id: taskId, projectId } });
      await requireProjectRecord(
        Promise.resolve(result.count > 0),
        "TASK_NOT_FOUND",
        "Задача не найдена.",
      );
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/approvals",
    validateRequest({ params: projectParamsSchema, body: approvalBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof approvalBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      await requireProject(client, projectId);
      const now = new Date();
      const isSent = input.status !== "DRAFT";
      const isAnswered =
        input.status === "APPROVED" || input.status === "CHANGES_REQUESTED";
      const approval = await client.workspaceProjectApproval.create({
        data: {
          projectId,
          ...input,
          sentAt: isSent ? now : null,
          respondedAt: isAnswered ? now : null,
        },
        select: approvalSelect,
      });
      response.status(201).json({ approval });
    },
  );

  router.patch(
    "/projects/:projectId/approvals/:approvalId",
    validateRequest({
      params: approvalParamsSchema,
      body: approvalUpdateSchema,
    }),
    async (_request, response) => {
      const { projectId, approvalId } = response.locals.input.params as z.infer<
        typeof approvalParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof approvalUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectApproval.findFirst({
        where: { id: approvalId, projectId },
        select: {
          id: true,
          status: true,
          sentAt: true,
          title: true,
          details: true,
        },
      });
      await requireProjectRecord(
        Promise.resolve(existing),
        "APPROVAL_NOT_FOUND",
        "Согласование не найдено.",
      );
      let timestamps = {};
      if (input.status !== undefined && input.status !== existing?.status) {
        const now = new Date();
        if (input.status === "DRAFT") {
          timestamps = { sentAt: null, respondedAt: null };
        } else if (input.status === "WAITING") {
          timestamps = { sentAt: now, respondedAt: null };
        } else {
          timestamps = {
            sentAt: existing?.sentAt ?? now,
            respondedAt: now,
          };
        }
      }
      const invalidatesShare =
        (input.title !== undefined && input.title !== existing?.title) ||
        (input.details !== undefined && input.details !== existing?.details) ||
        (input.status !== undefined && input.status !== "WAITING");
      const approval = await client.workspaceProjectApproval.update({
        where: { id: approvalId },
        data: {
          ...input,
          ...timestamps,
          ...(invalidatesShare
            ? { shareTokenHash: null, shareExpiresAt: null }
            : {}),
        },
        select: approvalSelect,
      });
      response.json({ approval });
    },
  );

  router.delete(
    "/projects/:projectId/approvals/:approvalId",
    validateRequest({ params: approvalParamsSchema }),
    async (_request, response) => {
      const { projectId, approvalId } = response.locals.input.params as z.infer<
        typeof approvalParamsSchema
      >;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectApproval.deleteMany({
        where: { id: approvalId, projectId },
      });
      await requireProjectRecord(
        Promise.resolve(result.count > 0),
        "APPROVAL_NOT_FOUND",
        "Согласование не найдено.",
      );
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/materials",
    validateRequest({ params: projectParamsSchema, body: materialBodySchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof materialBodySchema
      >;
      const client = getProjectOperationsDatabase(database);
      await requireProject(client, projectId);
      const material = await client.workspaceProjectMaterial.create({
        data: {
          projectId,
          ...input,
          dueAt: dateValue(input.dueAt),
          receivedAt: input.status === "RECEIVED" ? new Date() : null,
        },
        select: materialSelect,
      });
      response.status(201).json({ material });
    },
  );

  router.patch(
    "/projects/:projectId/materials/:materialId",
    validateRequest({
      params: materialParamsSchema,
      body: materialUpdateSchema,
    }),
    async (_request, response) => {
      const { projectId, materialId } = response.locals.input.params as z.infer<
        typeof materialParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof materialUpdateSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing = await client.workspaceProjectMaterial.findFirst({
        where: { id: materialId, projectId },
        select: { id: true, status: true },
      });
      await requireProjectRecord(
        Promise.resolve(existing),
        "MATERIAL_NOT_FOUND",
        "Материал не найден.",
      );
      const data = {
        ...input,
        ...(input.dueAt === undefined ? {} : { dueAt: dateValue(input.dueAt) }),
        ...(input.status === undefined || input.status === existing?.status
          ? {}
          : {
              receivedAt: input.status === "RECEIVED" ? new Date() : null,
            }),
      };
      const material = await client.workspaceProjectMaterial.update({
        where: { id: materialId },
        data,
        select: materialSelect,
      });
      response.json({ material });
    },
  );

  router.delete(
    "/projects/:projectId/materials/:materialId",
    validateRequest({ params: materialParamsSchema }),
    async (_request, response) => {
      const { projectId, materialId } = response.locals.input.params as z.infer<
        typeof materialParamsSchema
      >;
      const result = await getProjectOperationsDatabase(
        database,
      ).workspaceProjectMaterial.deleteMany({
        where: { id: materialId, projectId },
      });
      await requireProjectRecord(
        Promise.resolve(result.count > 0),
        "MATERIAL_NOT_FOUND",
        "Материал не найден.",
      );
      response.status(204).end();
    },
  );

  return router;
};
