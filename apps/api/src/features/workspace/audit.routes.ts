import type { RequestHandler, Response } from "express";
import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { AdminSessionIdentity } from "../auth/auth.security.js";

const historyParamsSchema = z.object({ projectId: z.uuid() });
const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const entityLabels: Record<string, string> = {
  projects: "Проект",
  clients: "Клиент",
  tasks: "Задача",
  stages: "Этап",
  payments: "Оплата",
  expenses: "Расход",
  templates: "Шаблон",
  "android-updates": "Версия Android",
  users: "Участник команды",
  files: "Файл",
  approvals: "Согласование",
  materials: "Материал",
  "payment-stages": "План оплаты",
  "estimate-items": "Смета",
};

const projectUuidFromPath = (path: string) => {
  const match = path.match(/^\/projects\/([0-9a-f-]{36})(?:\/|$)/iu);
  return match?.[1] ?? null;
};

const getEntityType = (path: string) => {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "projects" && parts[1]) return parts[2] ?? "projects";
  return parts.at(-1) ?? "workspace";
};

const mutationAction = (method: string) => {
  if (method === "POST") return "Добавлено";
  if (method === "DELETE") return "Удалено";
  return "Изменено";
};

export const createAuditLogger = (
  database?: DatabaseClient,
): RequestHandler =>
  (request, response, next) => {
    const method = request.method.toUpperCase();
    const identity = response.locals.adminSession as
      | AdminSessionIdentity
      | undefined;
    if (!database || !identity || !["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      next();
      return;
    }

    let projectId = projectUuidFromPath(request.path);
    const originalJson = response.json.bind(response);
    response.json = ((body?: unknown) => {
      if (!projectId && method === "POST" && request.path === "/projects") {
        if (body && typeof body === "object" && "project" in body) {
          const project = (body as { project?: { id?: unknown } }).project;
          if (typeof project?.id === "string") projectId = project.id;
        }
      }
      return originalJson(body as never);
    }) as Response["json"];

    response.once("finish", () => {
      if (response.statusCode < 200 || response.statusCode >= 400) return;
      const entityType = getEntityType(request.path);
      const label = entityLabels[entityType] ?? "Запись";
      void database.workspaceAuditEvent
        .create({
          data: {
            projectId,
            actorUsername: identity.username,
            actorRole: identity.role,
            action: mutationAction(method),
            entityType,
            summary: `${label}: ${mutationAction(method).toLowerCase()}`,
          },
        })
        .catch(() => undefined);
    });
    next();
  };

export const createAuditRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  const requireDatabase = () => {
    if (!database)
      throw new HttpError(
        503,
        "DATABASE_NOT_CONFIGURED",
        "Журнал действий ещё не подключён.",
      );
    return database;
  };

  router.get(
    "/activity",
    validateRequest({ query: activityQuerySchema }),
    async (_request, response) => {
      const { limit } = response.locals.input.query as z.infer<
        typeof activityQuerySchema
      >;
      const events = await requireDatabase().workspaceAuditEvent.findMany({
        select: {
          id: true,
          projectId: true,
          actorUsername: true,
          actorRole: true,
          action: true,
          entityType: true,
          summary: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit,
      });
      response.json({ events });
    },
  );

  router.get(
    "/projects/:projectId/history",
    validateRequest({ params: historyParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof historyParamsSchema
      >;
      const client = requireDatabase();
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project)
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      const events = await client.workspaceAuditEvent.findMany({
        where: { projectId },
        select: {
          id: true,
          projectId: true,
          actorUsername: true,
          actorRole: true,
          action: true,
          entityType: true,
          summary: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
      });
      response.json({ events });
    },
  );

  return router;
};
