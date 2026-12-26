import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { AdminAuthConfig } from "../auth/auth.security.js";
import { requireAdmin } from "../auth/auth.security.js";

const isoDateSchema = z
  .string()
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Введите корректную дату.",
  );
const amountSchema = z
  .string()
  .regex(/^\d{1,16}$/u, "Сумма должна быть указана в копейках.");
const statusSchema = z.enum(["ACCEPTED", "REVISION", "COMPLETED"]);
const paymentKindSchema = z.enum(["ADVANCE", "PARTIAL", "FINAL"]);

const clientBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(3).max(32),
  website: z.string().trim().max(255).default(""),
  address: z.string().trim().max(500).default(""),
});

const projectBodySchema = z.object({
  clientId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  totalKopecks: amountSchema,
  deadlineAt: isoDateSchema.nullable().default(null),
  nextAction: z.string().trim().max(500).default(""),
  nextActionAt: isoDateSchema.nullable().default(null),
  notes: z.string().trim().max(5000).default(""),
});

const projectUpdateSchema = z
  .object({
    status: statusSchema.optional(),
    nextAction: z.string().trim().max(500).optional(),
    nextActionAt: isoDateSchema.nullable().optional(),
    deadlineAt: isoDateSchema.nullable().optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите хотя бы одно поле для изменения.",
  );

const paymentBodySchema = z.object({
  amountKopecks: amountSchema,
  kind: paymentKindSchema,
  paidAt: isoDateSchema,
  note: z.string().trim().max(500).default(""),
});

const expenseBodySchema = z.object({
  amountKopecks: amountSchema,
  title: z.string().trim().min(1).max(160),
  spentAt: isoDateSchema,
});

const projectParamsSchema = z.object({ projectId: z.uuid() });

const getDatabase = (database?: DatabaseClient) => {
  if (!database) {
    throw new HttpError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "Хранилище рабочей зоны ещё не подключено.",
    );
  }
  return database;
};

const normalizePhoneKey = (phone: string) =>
  phone.replace(/[^\d+]/gu, "").slice(0, 32);
const hasUniqueError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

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

export const createWorkspaceRouter = ({
  database,
  auth,
}: {
  readonly database?: DatabaseClient;
  readonly auth: AdminAuthConfig;
}): Router => {
  const router = Router();
  router.use(requireAdmin(auth));
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/", async (_request, response) => {
    const client = getDatabase(database);
    const [clients, projects] = await Promise.all([
      client.workspaceClient.findMany({
        select: {
          id: true,
          name: true,
          phone: true,
          website: true,
          address: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
      }),
      client.workspaceProject.findMany({
        include: {
          client: { select: { name: true } },
          payments: { orderBy: { paidAt: "desc" } },
          expenses: { orderBy: { spentAt: "desc" } },
        },
        orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
      }),
    ]);

    response.json({
      clients,
      projects: projects.map((project) => {
        const { client: relatedClient, ...projectData } = project;
        return {
          ...projectData,
          totalKopecks: project.totalKopecks.toString(),
          clientName: relatedClient.name,
          payments: project.payments.map((payment) => ({
            ...payment,
            amountKopecks: payment.amountKopecks.toString(),
          })),
          expenses: project.expenses.map((expense) => ({
            ...expense,
            amountKopecks: expense.amountKopecks.toString(),
          })),
        };
      }),
    });
  });

  router.post(
    "/clients",
    validateRequest({ body: clientBodySchema }),
    async (_request, response, next) => {
      const input = response.locals.input.body as z.infer<
        typeof clientBodySchema
      >;
      const phoneKey = normalizePhoneKey(input.phone);
      if (phoneKey.replace(/\D/gu, "").length < 4) {
        next(
          new HttpError(
            400,
            "INVALID_PHONE",
            "Укажите рабочий номер телефона.",
          ),
        );
        return;
      }
      try {
        const client = await getDatabase(database).workspaceClient.create({
          data: { ...input, phoneKey },
          select: {
            id: true,
            name: true,
            phone: true,
            website: true,
            address: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        response.status(201).json({ client });
      } catch (error) {
        if (hasUniqueError(error)) {
          next(
            new HttpError(
              409,
              "CLIENT_PHONE_EXISTS",
              "Клиент с таким телефоном уже есть в списке.",
            ),
          );
          return;
        }
        next(error);
      }
    },
  );

  router.post(
    "/projects",
    validateRequest({ body: projectBodySchema }),
    async (_request, response, next) => {
      const input = response.locals.input.body as z.infer<
        typeof projectBodySchema
      >;
      if (BigInt(input.totalKopecks) <= 0n) {
        next(
          new HttpError(
            400,
            "INVALID_AMOUNT",
            "Стоимость проекта должна быть больше нуля.",
          ),
        );
        return;
      }
      const client = getDatabase(database);
      const exists = await client.workspaceClient.findUnique({
        where: { id: input.clientId },
        select: { id: true },
      });
      if (!exists) {
        next(new HttpError(404, "CLIENT_NOT_FOUND", "Клиент не найден."));
        return;
      }
      const project = await client.workspaceProject.create({
        data: {
          ...input,
          totalKopecks: BigInt(input.totalKopecks),
          deadlineAt: input.deadlineAt ? new Date(input.deadlineAt) : null,
          nextActionAt: input.nextActionAt
            ? new Date(input.nextActionAt)
            : null,
        },
        include: { client: { select: { name: true } } },
      });
      const { client: relatedClient, ...projectData } = project;
      response.status(201).json({
        project: {
          ...projectData,
          totalKopecks: project.totalKopecks.toString(),
          clientName: relatedClient.name,
          payments: [],
          expenses: [],
        },
      });
    },
  );

  router.patch(
    "/projects/:projectId",
    validateRequest({ params: projectParamsSchema, body: projectUpdateSchema }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectUpdateSchema
      >;
      const data = {
        ...input,
        ...(input.deadlineAt === undefined
          ? {}
          : {
              deadlineAt: input.deadlineAt ? new Date(input.deadlineAt) : null,
            }),
        ...(input.nextActionAt === undefined
          ? {}
          : {
              nextActionAt: input.nextActionAt
                ? new Date(input.nextActionAt)
                : null,
            }),
      };
      try {
        const project = await getDatabase(database).workspaceProject.update({
          where: { id: projectId },
          data,
          select: {
            id: true,
            status: true,
            nextAction: true,
            nextActionAt: true,
            deadlineAt: true,
            updatedAt: true,
          },
        });
        response.json({ project });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2025"
        ) {
          next(new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден."));
          return;
        }
        next(error);
      }
    },
  );

  router.post(
    "/projects/:projectId/payments",
    validateRequest({ params: projectParamsSchema, body: paymentBodySchema }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof paymentBodySchema
      >;
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        next(new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден."));
        return;
      }
      try {
        const payment = await client.workspacePayment.create({
          data: {
            projectId,
            amountKopecks: parseAmount(input.amountKopecks),
            kind: input.kind,
            paidAt: new Date(input.paidAt),
            note: input.note,
          },
        });
        response.status(201).json({
          payment: {
            ...payment,
            amountKopecks: payment.amountKopecks.toString(),
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/projects/:projectId/expenses",
    validateRequest({ params: projectParamsSchema, body: expenseBodySchema }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof expenseBodySchema
      >;
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        next(new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден."));
        return;
      }
      try {
        const expense = await client.workspaceExpense.create({
          data: {
            projectId,
            amountKopecks: parseAmount(input.amountKopecks),
            title: input.title,
            spentAt: new Date(input.spentAt),
          },
        });
        response.status(201).json({
          expense: {
            ...expense,
            amountKopecks: expense.amountKopecks.toString(),
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
};
