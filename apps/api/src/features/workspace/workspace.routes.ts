import { Router } from "express";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";
import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import type { AdminAuthConfig } from "../auth/auth.security.js";
import { requireAdmin, requireWorkspaceRole } from "../auth/auth.security.js";
import { createAndroidUpdatesRouter } from "./android-updates.routes.js";
import { createAuditLogger, createAuditRouter } from "./audit.routes.js";
import { normalizePhoneKey } from "./client-identity.js";
import { createDashboardSummaryRouter } from "./dashboard-summary.routes.js";
import { createHomepageAnnouncementAdminRouter } from "./homepage-announcement.routes.js";
import { createLeadEstimateAdminRouter } from "./lead-estimate.routes.js";
import { createOfflineSnapshotRouter } from "./offline.routes.js";
import { createOrderTrackingAdminRouter } from "./order-tracking.routes.js";
import { createPortfolioRouter } from "./portfolio.routes.js";
import { createProjectApprovalsShareRouter } from "./project-approvals-share.routes.js";
import { createProjectContactInteractionsRouter } from "./project-contact-interactions.routes.js";
import { createProjectContractsRouter } from "./project-contracts.routes.js";
import { createProjectFilesRouter } from "./project-files.routes.js";
import { createProjectPlanningRouter } from "./project-planning.routes.js";
import { createProjectPortalAdminRouter } from "./project-portal.routes.js";
import {
  decryptProjectRegistrarCredentials,
  encryptProjectRegistrarCredentials,
} from "./project-registrar-credentials.crypto.js";
import { createProjectStagesRouter } from "./project-stages.routes.js";
import { createProjectTemplatesRouter } from "./project-templates.routes.js";
import { createProjectWorkflowRouter } from "./project-workflow.routes.js";
import { createWorkspacePromotionsRouter } from "./promotions.routes.js";
import { createWorkspacePublicReviewsRouter } from "./public-reviews.routes.js";
import { createWorkspaceRecordDeletionRouter } from "./record-deletion.routes.js";
import { createSearchRouter } from "./search.routes.js";
import { createServicePricesRouter } from "./service-prices.routes.js";
import { createTeamRouter } from "./team.routes.js";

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

const clientStatusSchema = z.enum(["LEAD", "ACTIVE", "PAUSED", "ARCHIVED"]);
const contactPreferenceSchema = z.enum([
  "PHONE",
  "EMAIL",
  "TELEGRAM",
  "WHATSAPP",
  "OTHER",
]);

const clientBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(3).max(32),
  company: z.string().trim().max(160).default(""),
  email: z
    .string()
    .trim()
    .max(254)
    .refine(
      (value) => value === "" || z.email().safeParse(value).success,
      "Введите корректный адрес электронной почты.",
    )
    .default(""),
  website: z.string().trim().max(255).default(""),
  address: z.string().trim().max(500).default(""),
  source: z.string().trim().max(120).default(""),
  contactPreference: contactPreferenceSchema.default("PHONE"),
  status: clientStatusSchema.default("LEAD"),
  notes: z.string().trim().max(3000).default(""),
  assignedTo: z.string().trim().min(1).max(64).nullable().default(null),
  nextContactAction: z.string().trim().max(500).default(""),
  nextContactAt: isoDateSchema.nullable().default(null),
});

const clientUpdateSchema = clientBodySchema
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите хотя бы одно поле для изменения.",
  );
const clientParamsSchema = z.object({ clientId: z.uuid() });
const clientInteractionTypeSchema = z.enum([
  "CALL",
  "MESSAGE",
  "MEETING",
  "OTHER",
]);
const clientInteractionChannelSchema = z.enum([
  "PHONE",
  "EMAIL",
  "TELEGRAM",
  "WHATSAPP",
  "IN_PERSON",
  "OTHER",
]);
const clientInteractionBodySchema = z.object({
  type: clientInteractionTypeSchema,
  channel: clientInteractionChannelSchema,
  summary: z.string().trim().min(1).max(2000),
  occurredAt: isoDateSchema,
  clientMutationId: z.uuid().optional(),
});
const clientInteractionSelect = {
  id: true,
  clientId: true,
  type: true,
  channel: true,
  summary: true,
  servicePriceItemId: true,
  serviceTitleSnapshot: true,
  brief: true,
  preliminaryAmountKopecks: true,
  preliminaryWorkDays: true,
  clientMutationId: true,
  occurredAt: true,
  createdAt: true,
} as const;
const clientSelect = {
  id: true,
  name: true,
  phone: true,
  company: true,
  email: true,
  website: true,
  address: true,
  source: true,
  contactPreference: true,
  status: true,
  notes: true,
  assignedTo: true,
  nextContactAction: true,
  nextContactAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const clientSummarySelect = {
  ...clientSelect,
  interactions: {
    where: { serviceTitleSnapshot: { not: null } },
    orderBy: { occurredAt: "desc" },
    take: 1,
    select: { serviceTitleSnapshot: true },
  },
} as const;

const serializeClientInteraction = <
  T extends { preliminaryAmountKopecks: bigint | null },
>(interaction: T) => ({
  ...interaction,
  preliminaryAmountKopecks:
    interaction.preliminaryAmountKopecks?.toString() ?? null,
});

const projectBodySchema = z.object({
  clientId: z.uuid(),
  templateId: z.uuid().nullable().default(null),
  title: z.string().trim().min(1).max(160),
  totalKopecks: amountSchema,
  deadlineAt: isoDateSchema.nullable().default(null),
  nextAction: z.string().trim().max(500).default(""),
  nextActionAt: isoDateSchema.nullable().default(null),
  notes: z.string().trim().max(5000).default(""),
});

const projectUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    status: statusSchema.optional(),
    nextAction: z.string().trim().max(500).optional(),
    nextActionAt: isoDateSchema.nullable().optional(),
    deadlineAt: isoDateSchema.nullable().optional(),
    notes: z.string().trim().max(5000).optional(),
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
const projectRegistrarCredentialsBodySchema = z.object({
  login: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(2048),
});
const projectContactParamsSchema = z.object({
  projectId: z.uuid(),
  contactId: z.uuid(),
});
const projectContactBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(3).max(32),
  question: z.string().trim().max(2000).default(""),
});
const projectContactUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(3).max(32).optional(),
    question: z.string().trim().max(2000).optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите хотя бы одно поле для изменения.",
  );
const projectContactSelect = {
  id: true,
  projectId: true,
  name: true,
  phone: true,
  question: true,
  createdAt: true,
  updatedAt: true,
} as const;
const projectWorkLogBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  durationMinutes: z.number().int().min(0).max(10_080).default(0),
});
const projectWorkLogUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    durationMinutes: z.number().int().min(0).max(10_080).optional(),
  })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Укажите заголовок или пояснение для изменения.",
  );
const projectWorkLogParamsSchema = z.object({
  projectId: z.uuid(),
  workLogId: z.uuid(),
});
const projectWorkLogSelect = {
  id: true,
  projectId: true,
  title: true,
  description: true,
  durationMinutes: true,
  createdAt: true,
  updatedAt: true,
} as const;
const projectCheckParamsSchema = z.object({
  projectId: z.uuid(),
  checkId: z.uuid(),
});
const projectCheckBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
});
const projectCheckUpdateSchema = z.object({
  completed: z.boolean(),
});
const projectCheckSelect = {
  id: true,
  projectId: true,
  title: true,
  completed: true,
  position: true,
  isCustom: true,
  createdAt: true,
  updatedAt: true,
} as const;
const defaultProjectStages = [
  "Бриф и подготовка материалов",
  "Структура и дизайн",
  "Разработка сайта",
  "Проверка и запуск",
] as const;

const defaultWebsiteChecks = [
  "Сверить страницы и материалы с задачей проекта",
  "Проверить ссылки, кнопки и навигацию",
  "Протестировать формы и отправку заявок (если есть)",
  "Проверить отображение на телефоне и планшете",
  "Проверить отображение в основных браузерах",
  "Проверить тексты, изображения и контактные данные",
  "Заполнить заголовки, описание и favicon",
  "Проверить домен, HTTPS и перенаправления (если подключены)",
  "Провести финальную проверку с заказчиком",
] as const;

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

const requireCredentialsEncryptionKey = (key: string | undefined) => {
  if (!key) {
    throw new HttpError(
      503,
      "CREDENTIALS_ENCRYPTION_NOT_CONFIGURED",
      "Защищённое хранилище доступов регистратора ещё не настроено.",
    );
  }
  return key;
};

export const createWorkspaceRouter = ({
  database,
  auth,
  credentialsEncryptionKey,
  storage,
}: {
  readonly database?: DatabaseClient;
  readonly auth: AdminAuthConfig;
  readonly credentialsEncryptionKey?: string;
  readonly storage?: AppConfig["storage"];
}): Router => {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(requireAdmin(auth, database));
  router.use(requireWorkspaceRole());
  router.use(createAuditLogger(database));
  router.use(createAuditRouter({ database }));

  router.get("/", async (_request, response) => {
    const client = getDatabase(database);
    const [clients, projects] = await Promise.all([
      client.workspaceClient.findMany({
        select: clientSummarySelect,
        orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
      }),
      client.workspaceProject.findMany({
        include: {
          client: { select: { name: true } },
          payments: { orderBy: { paidAt: "desc" } },
          expenses: { orderBy: { spentAt: "desc" } },
          contacts: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          workLogs: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          },
          checks: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
          tasks: { orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }] },
          stages: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
          approvals: {
            select: {
              id: true,
              projectId: true,
              title: true,
              details: true,
              status: true,
              clientComment: true,
              sentAt: true,
              respondedAt: true,
              shareExpiresAt: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
          },
          files: {
            select: {
              id: true,
              projectId: true,
              fileName: true,
              contentType: true,
              sizeBytes: true,
              caption: true,
              contextType: true,
              contextId: true,
              contextTitle: true,
              clientVisible: true,
              createdAt: true,
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          },
          materials: { orderBy: [{ dueAt: "asc" }, { requestedAt: "asc" }] },
          changeRequests: { orderBy: [{ createdAt: "desc" }] },
          renewals: { orderBy: [{ renewalAt: "asc" }] },
          paymentStages: {
            include: { payment: { select: { id: true, paidAt: true } } },
            orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
          },
          estimateItems: {
            orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          },
          portalShare: { select: { expiresAt: true, revokedAt: true } },
        },
        orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
      }),
    ]);

    response.json({
      clients: clients.map(({ interactions, ...clientRecord }) => ({
        ...clientRecord,
        lastRequestedService: interactions[0]?.serviceTitleSnapshot ?? null,
      })),
      projects: projects.map((project) => {
        const { client: relatedClient, portalShare, ...projectData } = project;
        const files = (project.files ?? []).map((file) => ({
          ...file,
          sizeBytes: file.sizeBytes.toString(),
        }));
        const paymentFiles = new Map<string, typeof files>();
        for (const file of files) {
          if (file.contextType !== "PAYMENT" || !file.contextId) continue;
          const attachments = paymentFiles.get(file.contextId) ?? [];
          attachments.push(file);
          paymentFiles.set(file.contextId, attachments);
        }
        return {
          ...projectData,
          totalKopecks: project.totalKopecks.toString(),
          clientName: relatedClient.name,
          payments: project.payments.map((payment) => ({
            ...payment,
            amountKopecks: payment.amountKopecks.toString(),
            files: paymentFiles.get(payment.id) ?? [],
          })),
          expenses: project.expenses.map((expense) => ({
            ...expense,
            amountKopecks: expense.amountKopecks.toString(),
          })),
          tasks: project.tasks ?? [],
          stages: project.stages ?? [],
          approvals: (project.approvals ?? []).map((approval) => ({
            ...approval,
            hasActiveShare:
              approval.status === "WAITING" &&
              approval.shareExpiresAt !== null &&
              approval.shareExpiresAt > new Date(),
          })),
          files,
          materials: project.materials ?? [],
          changeRequests: (project.changeRequests ?? []).map(
            (changeRequest) => ({
              ...changeRequest,
              extraCostKopecks:
                changeRequest.extraCostKopecks?.toString() ?? null,
            }),
          ),
          renewals: (project.renewals ?? []).map((renewal) => ({
            ...renewal,
            amountKopecks: renewal.amountKopecks?.toString() ?? null,
          })),
          paymentStages: (project.paymentStages ?? []).map((stage) => ({
            ...stage,
            amountKopecks: stage.amountKopecks.toString(),
            payment: stage.payment
              ? {
                  id: stage.payment.id,
                  paidAt: stage.payment.paidAt,
                  files: paymentFiles.get(stage.payment.id) ?? [],
                }
              : null,
          })),
          estimateItems: (project.estimateItems ?? []).map((item) => ({
            ...item,
            amountKopecks: item.amountKopecks.toString(),
          })),
          portalHasActiveShare: Boolean(
            portalShare &&
            !portalShare.revokedAt &&
            portalShare.expiresAt > new Date(),
          ),
          portalShareExpiresAt: portalShare?.expiresAt ?? null,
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
      if (
        input.assignedTo &&
        input.assignedTo.toLowerCase() !== auth.username.toLowerCase()
      ) {
        const assignee = await getDatabase(database).workspaceAdminUser.findUnique({
          where: { username: input.assignedTo },
          select: { active: true },
        });
        if (!assignee?.active) {
          next(
            new HttpError(
              400,
              "INVALID_CLIENT_ASSIGNEE",
              "Выберите активного пользователя команды.",
            ),
          );
          return;
        }
      }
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
          data: {
            ...input,
            nextContactAt: input.nextContactAt
              ? new Date(input.nextContactAt)
              : null,
            phoneKey,
          },
          select: clientSelect,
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

  router.patch(
    "/clients/:clientId",
    validateRequest({ params: clientParamsSchema, body: clientUpdateSchema }),
    async (_request, response, next) => {
      const { clientId } = response.locals.input.params as z.infer<
        typeof clientParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof clientUpdateSchema
      >;
      const phoneKey =
        input.phone === undefined ? undefined : normalizePhoneKey(input.phone);
      if (
        input.assignedTo &&
        input.assignedTo.toLowerCase() !== auth.username.toLowerCase()
      ) {
        const assignee = await getDatabase(database).workspaceAdminUser.findUnique({
          where: { username: input.assignedTo },
          select: { active: true },
        });
        if (!assignee?.active) {
          next(
            new HttpError(
              400,
              "INVALID_CLIENT_ASSIGNEE",
              "Выберите активного пользователя команды.",
            ),
          );
          return;
        }
      }
      if (phoneKey && phoneKey.replace(/\D/gu, "").length < 4) {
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
        const client = await getDatabase(database).workspaceClient.update({
          where: { id: clientId },
          data: {
            ...input,
            ...(input.nextContactAt === undefined
              ? {}
              : {
                  nextContactAt: input.nextContactAt
                    ? new Date(input.nextContactAt)
                    : null,
                }),
            ...(phoneKey ? { phoneKey } : {}),
          },
          select: clientSelect,
        });
        response.json({ client });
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
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2025"
        ) {
          next(new HttpError(404, "CLIENT_NOT_FOUND", "Клиент не найден."));
          return;
        }
        next(error);
      }
    },
  );

  router.get(
    "/clients/:clientId/interactions",
    validateRequest({ params: clientParamsSchema }),
    async (_request, response, next) => {
      const { clientId } = response.locals.input.params as z.infer<
        typeof clientParamsSchema
      >;
      const client = getDatabase(database);
      const exists = await client.workspaceClient.findUnique({
        where: { id: clientId },
        select: { id: true },
      });
      if (!exists) {
        next(new HttpError(404, "CLIENT_NOT_FOUND", "Клиент не найден."));
        return;
      }
      const interactions = await client.workspaceClientInteraction.findMany({
        where: { clientId },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        select: clientInteractionSelect,
      });
      response.json({ interactions: interactions.map(serializeClientInteraction) });
    },
  );

  router.post(
    "/clients/:clientId/interactions",
    validateRequest({
      params: clientParamsSchema,
      body: clientInteractionBodySchema,
    }),
    async (_request, response, next) => {
      const { clientId } = response.locals.input.params as z.infer<
        typeof clientParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof clientInteractionBodySchema
      >;
      const client = getDatabase(database);
      const exists = await client.workspaceClient.findUnique({
        where: { id: clientId },
        select: { id: true },
      });
      if (!exists) {
        next(new HttpError(404, "CLIENT_NOT_FOUND", "Клиент не найден."));
        return;
      }
      if (input.clientMutationId) {
        const previous = await client.workspaceClientInteraction.findUnique({
          where: { clientMutationId: input.clientMutationId },
          select: clientInteractionSelect,
        });
        if (previous) {
          if (previous.clientId !== clientId) {
            next(
              new HttpError(
                409,
                "CLIENT_MUTATION_ID_CONFLICT",
                "Этот офлайн-черновик уже привязан к другой карточке.",
              ),
            );
            return;
          }
          response.json({ interaction: serializeClientInteraction(previous) });
          return;
        }
      }
      try {
        const interaction = await client.workspaceClientInteraction.create({
          data: {
            clientId,
            ...input,
            occurredAt: new Date(input.occurredAt),
          },
          select: clientInteractionSelect,
        });
        response.status(201).json({ interaction: serializeClientInteraction(interaction) });
      } catch (error) {
        if (hasUniqueError(error) && input.clientMutationId) {
          const previous = await client.workspaceClientInteraction.findUnique({
            where: { clientMutationId: input.clientMutationId },
            select: clientInteractionSelect,
          });
          if (previous?.clientId === clientId) {
            response.json({ interaction: serializeClientInteraction(previous) });
            return;
          }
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
      const template = input.templateId
        ? await client.workspaceProjectTemplate.findUnique({
            where: { id: input.templateId },
            select: { taskTitles: true, checkTitles: true, stageTitles: true },
          })
        : null;
      if (input.templateId && !template) {
        next(
          new HttpError(404, "TEMPLATE_NOT_FOUND", "Шаблон проекта не найден."),
        );
        return;
      }
      const { templateId: _templateId, ...projectInput } = input;
      const initialChecks = template?.checkTitles ?? defaultWebsiteChecks;
      const initialStages = template?.stageTitles.length
        ? template.stageTitles
        : defaultProjectStages;
      const project = await client.workspaceProject.create({
        data: {
          ...projectInput,
          totalKopecks: BigInt(input.totalKopecks),
          deadlineAt: input.deadlineAt ? new Date(input.deadlineAt) : null,
          nextActionAt: input.nextActionAt
            ? new Date(input.nextActionAt)
            : null,
          checks: {
            create: initialChecks.map((title, position) => ({
              title,
              position,
            })),
          },
          stages: {
            create: initialStages.map((title, position) => ({
              title,
              position,
            })),
          },
          ...(template
            ? {
                tasks: {
                  create: template.taskTitles.map((title) => ({ title })),
                },
              }
            : {}),
        },
        include: {
          client: { select: { name: true } },
          checks: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
          workLogs: true,
          tasks: true,
          stages: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
        },
      });
      const { client: relatedClient, ...projectData } = project;
      response.status(201).json({
        project: {
          ...projectData,
          totalKopecks: project.totalKopecks.toString(),
          clientName: relatedClient.name,
          payments: [],
          expenses: [],
          contacts: [],
          workLogs: project.workLogs,
          checks: project.checks,
          tasks: project.tasks ?? [],
          stages: project.stages ?? [],
          approvals: [],
          files: [],
          materials: [],
          changeRequests: [],
          renewals: [],
          paymentStages: [],
          estimateItems: [],
          portalHasActiveShare: false,
          portalShareExpiresAt: null,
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
            title: true,
            status: true,
            nextAction: true,
            nextActionAt: true,
            deadlineAt: true,
            notes: true,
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

  router.get(
    "/projects/:projectId/regru-credentials",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const encryptionKey = requireCredentialsEncryptionKey(
        credentialsEncryptionKey,
      );
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }
      const encrypted =
        await client.workspaceProjectRegistrarCredential.findUnique({
          where: { projectId },
          select: { encryptedPayload: true, iv: true, authTag: true },
        });
      if (!encrypted) {
        response.json({ credentials: null });
        return;
      }
      try {
        response.json({
          credentials: decryptProjectRegistrarCredentials(
            encrypted,
            encryptionKey,
            projectId,
          ),
        });
      } catch {
        throw new HttpError(
          500,
          "CREDENTIALS_DECRYPTION_FAILED",
          "Не удалось открыть сохранённые данные REG.RU.",
        );
      }
    },
  );

  router.patch(
    "/projects/:projectId/regru-credentials",
    validateRequest({
      params: projectParamsSchema,
      body: projectRegistrarCredentialsBodySchema,
    }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectRegistrarCredentialsBodySchema
      >;
      const encryptionKey = requireCredentialsEncryptionKey(
        credentialsEncryptionKey,
      );
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }
      const encrypted = encryptProjectRegistrarCredentials(
        input,
        encryptionKey,
        projectId,
      );
      const saved = await client.workspaceProjectRegistrarCredential.upsert({
        where: { projectId },
        create: { projectId, ...encrypted },
        update: encrypted,
        select: { updatedAt: true },
      });
      response.json({ saved: true, updatedAt: saved.updatedAt });
    },
  );

  router.get(
    "/projects/:projectId/nicru-credentials",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const encryptionKey = requireCredentialsEncryptionKey(
        credentialsEncryptionKey,
      );
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }
      const encrypted = await client.workspaceProjectNicRuCredential.findUnique(
        {
          where: { projectId },
          select: { encryptedPayload: true, iv: true, authTag: true },
        },
      );
      if (!encrypted) {
        response.json({ credentials: null });
        return;
      }
      try {
        response.json({
          credentials: decryptProjectRegistrarCredentials(
            encrypted,
            encryptionKey,
            projectId,
          ),
        });
      } catch {
        throw new HttpError(
          500,
          "CREDENTIALS_DECRYPTION_FAILED",
          "Не удалось открыть сохранённые данные NIC.RU.",
        );
      }
    },
  );

  router.patch(
    "/projects/:projectId/nicru-credentials",
    validateRequest({
      params: projectParamsSchema,
      body: projectRegistrarCredentialsBodySchema,
    }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectRegistrarCredentialsBodySchema
      >;
      const encryptionKey = requireCredentialsEncryptionKey(
        credentialsEncryptionKey,
      );
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }
      const encrypted = encryptProjectRegistrarCredentials(
        input,
        encryptionKey,
        projectId,
      );
      const saved = await client.workspaceProjectNicRuCredential.upsert({
        where: { projectId },
        create: { projectId, ...encrypted },
        update: encrypted,
        select: { updatedAt: true },
      });
      response.json({ saved: true, updatedAt: saved.updatedAt });
    },
  );

  router.post(
    "/projects/:projectId/contacts",
    validateRequest({
      params: projectParamsSchema,
      body: projectContactBodySchema,
    }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectContactBodySchema
      >;
      if (normalizePhoneKey(input.phone).replace(/\D/gu, "").length < 4) {
        next(
          new HttpError(
            400,
            "INVALID_PHONE",
            "Укажите рабочий номер телефона.",
          ),
        );
        return;
      }
      const client = getDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        next(new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден."));
        return;
      }
      const contact = await client.workspaceProjectContact.create({
        data: { projectId, ...input },
        select: projectContactSelect,
      });
      response.status(201).json({ contact });
    },
  );

  router.patch(
    "/projects/:projectId/contacts/:contactId",
    validateRequest({
      params: projectContactParamsSchema,
      body: projectContactUpdateSchema,
    }),
    async (_request, response, next) => {
      const { projectId, contactId } = response.locals.input.params as z.infer<
        typeof projectContactParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectContactUpdateSchema
      >;
      if (
        input.phone !== undefined &&
        normalizePhoneKey(input.phone).replace(/\D/gu, "").length < 4
      ) {
        next(
          new HttpError(
            400,
            "INVALID_PHONE",
            "Укажите рабочий номер телефона.",
          ),
        );
        return;
      }
      const client = getDatabase(database);
      const existing = await client.workspaceProjectContact.findFirst({
        where: { id: contactId, projectId },
        select: { id: true },
      });
      if (!existing) {
        next(new HttpError(404, "CONTACT_NOT_FOUND", "Контакт не найден."));
        return;
      }
      const contact = await client.workspaceProjectContact.update({
        where: { id: contactId },
        data: input,
        select: projectContactSelect,
      });
      response.json({ contact });
    },
  );

  router.delete(
    "/projects/:projectId/contacts/:contactId",
    validateRequest({ params: projectContactParamsSchema }),
    async (_request, response) => {
      const { projectId, contactId } = response.locals.input.params as z.infer<
        typeof projectContactParamsSchema
      >;
      const result = await getDatabase(
        database,
      ).workspaceProjectContact.deleteMany({
        where: { id: contactId, projectId },
      });
      if (result.count === 0) {
        throw new HttpError(404, "CONTACT_NOT_FOUND", "Контакт не найден.");
      }
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/work-logs",
    validateRequest({
      params: projectParamsSchema,
      body: projectWorkLogBodySchema,
    }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectWorkLogBodySchema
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
      const workLog = await client.workspaceProjectWorkLog.create({
        data: { projectId, ...input },
        select: projectWorkLogSelect,
      });
      response.status(201).json({ workLog });
    },
  );

  router.patch(
    "/projects/:projectId/work-logs/:workLogId",
    validateRequest({
      params: projectWorkLogParamsSchema,
      body: projectWorkLogUpdateSchema,
    }),
    async (_request, response, next) => {
      const { projectId, workLogId } = response.locals.input.params as z.infer<
        typeof projectWorkLogParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectWorkLogUpdateSchema
      >;
      const client = getDatabase(database);
      const existing = await client.workspaceProjectWorkLog.findFirst({
        where: { id: workLogId, projectId },
        select: { id: true },
      });
      if (!existing) {
        next(new HttpError(404, "WORK_LOG_NOT_FOUND", "Запись не найдена."));
        return;
      }
      const workLog = await client.workspaceProjectWorkLog.update({
        where: { id: workLogId },
        data: input,
        select: projectWorkLogSelect,
      });
      response.json({ workLog });
    },
  );

  router.delete(
    "/projects/:projectId/work-logs/:workLogId",
    validateRequest({ params: projectWorkLogParamsSchema }),
    async (_request, response) => {
      const { projectId, workLogId } = response.locals.input.params as z.infer<
        typeof projectWorkLogParamsSchema
      >;
      const result = await getDatabase(
        database,
      ).workspaceProjectWorkLog.deleteMany({
        where: { id: workLogId, projectId },
      });
      if (result.count === 0) {
        throw new HttpError(404, "WORK_LOG_NOT_FOUND", "Запись не найдена.");
      }
      response.status(204).end();
    },
  );

  router.post(
    "/projects/:projectId/checks",
    validateRequest({
      params: projectParamsSchema,
      body: projectCheckBodySchema,
    }),
    async (_request, response, next) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof projectCheckBodySchema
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
      const lastCheck = await client.workspaceProjectCheck.findFirst({
        where: { projectId },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const check = await client.workspaceProjectCheck.create({
        data: {
          projectId,
          title: input.title,
          position: (lastCheck?.position ?? -1) + 1,
          isCustom: true,
        },
        select: projectCheckSelect,
      });
      response.status(201).json({ check });
    },
  );

  router.patch(
    "/projects/:projectId/checks/:checkId",
    validateRequest({
      params: projectCheckParamsSchema,
      body: projectCheckUpdateSchema,
    }),
    async (_request, response, next) => {
      const { projectId, checkId } = response.locals.input.params as z.infer<
        typeof projectCheckParamsSchema
      >;
      const { completed } = response.locals.input.body as z.infer<
        typeof projectCheckUpdateSchema
      >;
      const client = getDatabase(database);
      const existing = await client.workspaceProjectCheck.findFirst({
        where: { id: checkId, projectId },
        select: { id: true },
      });
      if (!existing) {
        next(
          new HttpError(404, "CHECK_NOT_FOUND", "Пункт проверки не найден."),
        );
        return;
      }
      const check = await client.workspaceProjectCheck.update({
        where: { id: checkId },
        data: { completed },
        select: projectCheckSelect,
      });
      response.json({ check });
    },
  );

  router.delete(
    "/projects/:projectId/checks/:checkId",
    validateRequest({ params: projectCheckParamsSchema }),
    async (_request, response) => {
      const { projectId, checkId } = response.locals.input.params as z.infer<
        typeof projectCheckParamsSchema
      >;
      const client = getDatabase(database);
      const existing = await client.workspaceProjectCheck.findFirst({
        where: { id: checkId, projectId },
        select: { isCustom: true },
      });
      if (!existing) {
        throw new HttpError(
          404,
          "CHECK_NOT_FOUND",
          "Пункт проверки не найден.",
        );
      }
      if (!existing.isCustom) {
        throw new HttpError(
          400,
          "DEFAULT_CHECK_CANNOT_DELETE",
          "Стандартный пункт проверки нельзя удалить.",
        );
      }
      await client.workspaceProjectCheck.deleteMany({
        where: { id: checkId, projectId, isCustom: true },
      });
      response.status(204).end();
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

  router.use(createTeamRouter({ database, ownerUsername: auth.username }));
  router.use(createDashboardSummaryRouter({ database }));
  router.use(createLeadEstimateAdminRouter({ database }));
  router.use(createSearchRouter({ database }));
  router.use(createOfflineSnapshotRouter({ database }));
  router.use(createProjectWorkflowRouter({ database }));
  router.use(createProjectStagesRouter({ database }));
  router.use(createProjectContractsRouter({ database }));
  router.use(createProjectContactInteractionsRouter({ database }));
  router.use(createProjectPlanningRouter({ database }));
  router.use(createProjectPortalAdminRouter({ database }));
  router.use(createOrderTrackingAdminRouter({ database }));
  router.use(createProjectApprovalsShareRouter({ database }));
  router.use(
    createProjectFilesRouter({
      database,
      storage: storage ?? { apiUrl: undefined, projectToken: undefined },
    }),
  );
  router.use(createProjectTemplatesRouter({ database }));
  router.use(createServicePricesRouter({ database }));
  router.use(
    createPortfolioRouter({
      database,
      storage: storage ?? { apiUrl: undefined, projectToken: undefined },
    }),
  );
  router.use(createHomepageAnnouncementAdminRouter({ database }));
  router.use(createWorkspacePromotionsRouter({ database }));
  router.use(createWorkspacePublicReviewsRouter({ database }));
  router.use(
    createAndroidUpdatesRouter({
      database,
      storage: storage ?? { apiUrl: undefined, projectToken: undefined },
    }),
  );
  router.use(
    createWorkspaceRecordDeletionRouter({
      database,
      storage: storage ?? { apiUrl: undefined, projectToken: undefined },
    }),
  );

  return router;
};
