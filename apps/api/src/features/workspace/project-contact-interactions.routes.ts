import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { normalizePhoneKey } from "./client-identity.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const projectParamsSchema = z.object({ projectId: z.uuid() });
const interactionParamsSchema = z.object({
  projectId: z.uuid(),
  interactionId: z.uuid(),
});
const isoDateSchema = z
  .string()
  .refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Введите корректные дату и время.",
  );
const createInteractionSchema = z.object({
  contactId: z.uuid().nullable().default(null),
  action: z.enum(["CALL", "MESSAGE"]),
  scheduledAt: isoDateSchema,
  topic: z.string().trim().min(1).max(2000),
});
const updateInteractionSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("COMPLETED"),
    outcome: z.string().trim().min(1).max(2000),
    agreement: z.string().trim().max(2000).default(""),
  }),
  z.object({ status: z.literal("CANCELLED") }),
]);

const interactionSelect = {
  id: true,
  projectId: true,
  projectContactId: true,
  contactName: true,
  phone: true,
  action: true,
  scheduledAt: true,
  topic: true,
  status: true,
  outcome: true,
  agreement: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const hasUsablePhone = (phone: string) =>
  normalizePhoneKey(phone).replace(/\D/gu, "").length >= 4;

export const createProjectContactInteractionsRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get(
    "/projects/:projectId/contact-interactions",
    validateRequest({ params: projectParamsSchema }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }

      const interactions =
        await client.workspaceProjectContactInteraction.findMany({
          where: { projectId },
          orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
          select: interactionSelect,
        });
      response.json({ interactions });
    },
  );

  router.post(
    "/projects/:projectId/contact-interactions",
    validateRequest({
      params: projectParamsSchema,
      body: createInteractionSchema,
    }),
    async (_request, response) => {
      const { projectId } = response.locals.input.params as z.infer<
        typeof projectParamsSchema
      >;
      const input = response.locals.input.body as z.infer<
        typeof createInteractionSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const project = await client.workspaceProject.findUnique({
        where: { id: projectId },
        select: {
          id: true,
          client: { select: { name: true, phone: true } },
        },
      });
      if (!project) {
        throw new HttpError(404, "PROJECT_NOT_FOUND", "Проект не найден.");
      }

      const contact = input.contactId
        ? await client.workspaceProjectContact.findFirst({
            where: { id: input.contactId, projectId },
            select: { id: true, name: true, phone: true },
          })
        : null;
      if (input.contactId && !contact) {
        throw new HttpError(
          404,
          "CONTACT_NOT_FOUND",
          "Контакт не найден в этом проекте.",
        );
      }

      const contactName = contact?.name ?? project.client.name;
      const phone = contact?.phone ?? project.client.phone;
      if (!hasUsablePhone(phone)) {
        throw new HttpError(
          409,
          "CONTACT_PHONE_UNAVAILABLE",
          "У выбранного контакта нет рабочего номера телефона.",
        );
      }

      const interaction =
        await client.workspaceProjectContactInteraction.create({
          data: {
            projectId,
            projectContactId: contact?.id ?? null,
            contactName,
            phone,
            action: input.action,
            scheduledAt: new Date(input.scheduledAt),
            topic: input.topic,
          },
          select: interactionSelect,
        });
      response.status(201).json({ interaction });
    },
  );

  router.patch(
    "/projects/:projectId/contact-interactions/:interactionId",
    validateRequest({
      params: interactionParamsSchema,
      body: updateInteractionSchema,
    }),
    async (_request, response) => {
      const { projectId, interactionId } = response.locals.input
        .params as z.infer<typeof interactionParamsSchema>;
      const input = response.locals.input.body as z.infer<
        typeof updateInteractionSchema
      >;
      const client = getProjectOperationsDatabase(database);
      const existing =
        await client.workspaceProjectContactInteraction.findFirst({
          where: { id: interactionId, projectId },
          select: { id: true, status: true },
        });
      if (!existing) {
        throw new HttpError(
          404,
          "CONTACT_INTERACTION_NOT_FOUND",
          "Запись об общении не найдена.",
        );
      }
      if (existing.status !== "PLANNED") {
        throw new HttpError(
          409,
          "CONTACT_INTERACTION_ALREADY_CLOSED",
          "Эта запись уже отмечена как завершённая или отменённая.",
        );
      }

      const result = await client.workspaceProjectContactInteraction.updateMany(
        {
          where: { id: interactionId, projectId, status: "PLANNED" },
          data:
            input.status === "COMPLETED"
              ? {
                  status: "COMPLETED",
                  outcome: input.outcome,
                  agreement: input.agreement,
                  completedAt: new Date(),
                }
              : { status: "CANCELLED" },
        },
      );
      if (result.count === 0) {
        throw new HttpError(
          409,
          "CONTACT_INTERACTION_ALREADY_CLOSED",
          "Эта запись уже отмечена как завершённая или отменённая.",
        );
      }

      const interaction =
        await client.workspaceProjectContactInteraction.findFirst({
          where: { id: interactionId, projectId },
          select: interactionSelect,
        });
      if (!interaction) {
        throw new HttpError(
          404,
          "CONTACT_INTERACTION_NOT_FOUND",
          "Запись об общении не найдена.",
        );
      }
      response.json({ interaction });
    },
  );

  return router;
};
