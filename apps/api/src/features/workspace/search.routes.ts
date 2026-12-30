import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";

const dateSchema = z.string().refine((value) => Number.isFinite(Date.parse(value)));
const querySchema = z
  .object({
    q: z.string().trim().max(100).default(""),
    type: z.enum(["ALL", "PROJECT", "CLIENT", "TASK"]).default("ALL"),
    status: z
      .enum([
        "ACCEPTED",
        "REVISION",
        "COMPLETED",
        "LEAD",
        "ACTIVE",
        "PAUSED",
        "ARCHIVED",
        "TODO",
        "IN_PROGRESS",
        "WAITING_CLIENT",
        "DONE",
      ])
      .optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine(
    ({ from, to }) => !from || !to || Date.parse(from) <= Date.parse(to),
    { path: ["to"], message: "Конечная дата не может быть раньше начальной." },
  );

export const createSearchRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.get(
    "/search",
    validateRequest({ query: querySchema }),
    async (_request, response) => {
      if (!database)
        throw new HttpError(503, "DATABASE_NOT_CONFIGURED", "Поиск пока недоступен.");
      const { q, type, status, from, to } = response.locals.input.query as z.infer<
        typeof querySchema
      >;
      const search = q ? { contains: q, mode: "insensitive" as const } : undefined;
      const start = from ? new Date(from) : undefined;
      const end = to ? new Date(to) : undefined;
      const range = start || end
        ? { gte: start, lte: end }
        : undefined;
      const projectStatus = ["ACCEPTED", "REVISION", "COMPLETED"].includes(status ?? "")
        ? (status as "ACCEPTED" | "REVISION" | "COMPLETED")
        : undefined;
      const clientStatus = ["LEAD", "ACTIVE", "PAUSED", "ARCHIVED"].includes(status ?? "")
        ? (status as "LEAD" | "ACTIVE" | "PAUSED" | "ARCHIVED")
        : undefined;
      const taskStatus = ["TODO", "IN_PROGRESS", "WAITING_CLIENT", "DONE"].includes(status ?? "")
        ? (status as "TODO" | "IN_PROGRESS" | "WAITING_CLIENT" | "DONE")
        : undefined;

      const [projects, clients, tasks] = await Promise.all([
        type === "CLIENT" || type === "TASK"
          ? []
          : database.workspaceProject.findMany({
              where: {
                ...(projectStatus ? { status: projectStatus } : {}),
                ...(range ? { deadlineAt: range } : {}),
                ...(search
                  ? {
                      OR: [
                        { title: search },
                        { client: { name: search } },
                        { tasks: { some: { title: search } } },
                      ],
                    }
                  : {}),
              },
              select: {
                id: true,
                title: true,
                status: true,
                deadlineAt: true,
                client: { select: { name: true } },
              },
              orderBy: [{ deadlineAt: "asc" }, { updatedAt: "desc" }],
              take: 25,
            }),
        type === "PROJECT" || type === "TASK"
          ? []
          : database.workspaceClient.findMany({
              where: {
                ...(clientStatus ? { status: clientStatus } : {}),
                ...(range ? { createdAt: range } : {}),
                ...(search
                  ? {
                      OR: [
                        { name: search },
                        { company: search },
                        { phone: search },
                        { email: search },
                      ],
                    }
                  : {}),
              },
              select: {
                id: true,
                name: true,
                company: true,
                status: true,
                createdAt: true,
              },
              orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
              take: 25,
            }),
        type === "PROJECT" || type === "CLIENT"
          ? []
          : database.workspaceProjectTask.findMany({
              where: {
                ...(taskStatus ? { status: taskStatus } : {}),
                ...(range ? { dueAt: range } : {}),
                ...(search ? { OR: [{ title: search }, { description: search }] } : {}),
              },
              select: {
                id: true,
                title: true,
                status: true,
                dueAt: true,
                project: { select: { id: true, title: true } },
              },
              orderBy: [{ dueAt: "asc" }, { updatedAt: "desc" }],
              take: 25,
            }),
      ]);

      response.json({
        results: [
          ...projects.map((project) => ({
            type: "PROJECT" as const,
            id: project.id,
            title: project.title,
            subtitle: project.client.name,
            status: project.status,
            date: project.deadlineAt,
            href: `/projects/${project.id}`,
          })),
          ...clients.map((client) => ({
            type: "CLIENT" as const,
            id: client.id,
            title: client.name,
            subtitle: client.company || "Клиент",
            status: client.status,
            date: client.createdAt,
            href: `/clients?client=${client.id}`,
          })),
          ...tasks.map((task) => ({
            type: "TASK" as const,
            id: task.id,
            title: task.title,
            subtitle: task.project.title,
            status: task.status,
            date: task.dueAt,
            href: `/projects/${task.project.id}`,
          })),
        ],
      });
    },
  );
  return router;
};
