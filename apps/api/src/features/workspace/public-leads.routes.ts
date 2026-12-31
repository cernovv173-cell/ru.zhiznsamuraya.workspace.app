import { type RequestHandler, Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { normalizePhoneKey } from "./client-identity.js";
import {
  calculatePreliminaryLeadEstimate,
  readLeadEstimateRules,
} from "./lead-estimate.routes.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const requestBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^\+?[0-9()\s.-]+$/u, "Введите номер телефона без букв.")
      .refine((value) => {
        const digits = value.replace(/\D/gu, "");
        return digits.length >= 10 && digits.length <= 15;
      }, "Укажите номер телефона с кодом страны."),
    task: z.string().trim().min(3).max(1800),
    servicePriceItemId: z.uuid().nullable().optional().default(null),
    brief: z
      .object({
        pageCount: z.number().int().min(0).max(50).default(0),
        featureCount: z.number().int().min(0).max(30).default(0),
        integrationCount: z.number().int().min(0).max(20).default(0),
        business: z.string().trim().max(100).default(""),
        materials: z.string().trim().max(100).default(""),
        requestedTimeline: z.string().trim().max(100).default(""),
      })
      .default({
        pageCount: 0,
        featureCount: 0,
        integrationCount: 0,
        business: "",
        materials: "",
        requestedTimeline: "",
      }),
    consent: z.literal(true),
    website: z.string().trim().max(120).default(""),
    utmSource: z.enum(["vk", "max"]).optional(),
  })
  .strict();

const createSubmitRateLimiter = ({
  limit = 8,
  windowMilliseconds = 15 * 60_000,
  maxAddresses = 2_000,
}: {
  readonly limit?: number;
  readonly windowMilliseconds?: number;
  readonly maxAddresses?: number;
} = {}): RequestHandler => {
  const attempts = new Map<string, { count: number; resetAt: number }>();

  return (request, response, next) => {
    const now = Date.now();
    const address = request.ip || request.socket.remoteAddress || "unknown";
    let bucket = attempts.get(address);

    if (!bucket || bucket.resetAt <= now) {
      if (attempts.size >= maxAddresses) {
        for (const [key, value] of attempts) {
          if (value.resetAt <= now) attempts.delete(key);
        }
      }
      if (attempts.size >= maxAddresses) {
        response.setHeader(
          "Retry-After",
          String(Math.ceil(windowMilliseconds / 1000)),
        );
        next(
          new HttpError(
            429,
            "LEAD_RATE_LIMITED",
            "Слишком много заявок. Позвоните, пожалуйста, по указанному номеру.",
          ),
        );
        return;
      }
      bucket = { count: 0, resetAt: now + windowMilliseconds };
      attempts.set(address, bucket);
    }

    if (bucket.count >= limit) {
      response.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))),
      );
      next(
        new HttpError(
          429,
          "LEAD_RATE_LIMITED",
          "Слишком много заявок. Позвоните, пожалуйста, по указанному номеру.",
        ),
      );
      return;
    }

    bucket.count += 1;
    next();
  };
};

const isUniqueConstraintError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";

type LeadInteractionData = {
  summary: string;
  occurredAt: Date;
  servicePriceItemId: string | null;
  serviceTitleSnapshot: string | null;
  brief: {
    pageCount: number;
    featureCount: number;
    integrationCount: number;
    business: string;
    materials: string;
    requestedTimeline: string;
    task: string;
  };
  preliminaryAmountKopecks: bigint | null;
  preliminaryWorkDays: number | null;
};

const saveFollowUpForExistingClient = async (
  database: DatabaseClient,
  clientId: string,
  interactionData: LeadInteractionData,
  now: Date,
) =>
  database.$transaction(async (transaction) => {
    await transaction.workspaceClientInteraction.create({
      data: {
        clientId,
        type: "MESSAGE",
        channel: "OTHER",
        ...interactionData,
      },
    });
    await transaction.workspaceClient.update({
      where: { id: clientId },
      data: {
        nextContactAction: "Ответить на новую заявку с сайта",
        nextContactAt: now,
      },
    });
  });

export const createPublicLeadRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.post(
    "/",
    createSubmitRateLimiter(),
    validateRequest({ body: requestBodySchema }),
    async (_request, response, next) => {
      const input = response.locals.input.body as z.infer<
        typeof requestBodySchema
      >;

      if (input.website) {
        response.status(202).json({ submitted: true });
        return;
      }

      const client = getProjectOperationsDatabase(database);
      const phoneKey = normalizePhoneKey(input.phone);
      const now = new Date();
      const platformName =
        input.utmSource === "vk"
          ? "ВКонтакте"
          : input.utmSource === "max"
            ? "MAX"
            : undefined;
      const sourceLabel = platformName
        ? `Сайт «Жизнь самурая» · ${platformName}`
        : "Сайт «Жизнь самурая»";
      const attribution = platformName ? ` Источник: ${platformName}.` : "";
      const selectedService = input.servicePriceItemId
        ? await client.workspaceServicePriceItem.findFirst({
            where: { id: input.servicePriceItemId, active: true },
            select: {
              id: true,
              title: true,
              priceKopecks: true,
              promotionPriceKopecks: true,
              promotionEndsOn: true,
            },
          })
        : null;
      if (input.servicePriceItemId && !selectedService) {
        throw new HttpError(
          400,
          "PUBLIC_SERVICE_UNAVAILABLE",
          "Выбранная услуга больше недоступна. Обновите страницу и выберите её снова.",
        );
      }

      const today = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
      const promotionIsActive = Boolean(
        selectedService?.promotionPriceKopecks !== null &&
          selectedService?.promotionPriceKopecks !== undefined &&
          selectedService.promotionEndsOn &&
          selectedService.promotionEndsOn >= today,
      );
      const serviceBaseAmountKopecks = selectedService
        ? promotionIsActive
          ? selectedService.promotionPriceKopecks
          : selectedService.priceKopecks
        : null;
      const estimate = calculatePreliminaryLeadEstimate({
        rules: await readLeadEstimateRules(client),
        serviceBaseAmountKopecks,
        brief: input.brief,
      });
      const interactionSummary = `Заявка с сайта.${attribution} Имя: ${input.name}.${selectedService ? ` Услуга: ${selectedService.title}.` : ""} Запрос: ${input.task}. Согласие на связь отмечено.`;
      const interactionData: LeadInteractionData = {
        summary: interactionSummary,
        occurredAt: now,
        servicePriceItemId: selectedService?.id ?? null,
        serviceTitleSnapshot: selectedService?.title ?? null,
        brief: { ...input.brief, task: input.task },
        preliminaryAmountKopecks: estimate
          ? BigInt(estimate.amountKopecks)
          : null,
        preliminaryWorkDays: estimate?.workDays ?? null,
      };
      const existing = await client.workspaceClient.findUnique({
        where: { phoneKey },
        select: { id: true },
      });

      if (existing) {
        await saveFollowUpForExistingClient(
          client,
          existing.id,
          interactionData,
          now,
        );
        response.status(202).json({ submitted: true });
        return;
      }

      try {
        await client.$transaction(async (transaction) => {
          const created = await transaction.workspaceClient.create({
            data: {
              name: input.name,
              phone: input.phone,
              phoneKey,
              company: "",
              email: "",
              website: "",
              address: "",
              source: sourceLabel,
              contactPreference: "PHONE",
              status: "LEAD",
              notes: `Запрос с сайта (согласие на связь отмечено):\n${input.task}`,
              nextContactAction: "Ответить на заявку с сайта",
              nextContactAt: now,
            },
            select: { id: true },
          });
          await transaction.workspaceClientInteraction.create({
            data: {
              clientId: created.id,
              type: "MESSAGE",
              channel: "OTHER",
              ...interactionData,
            },
          });
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          next(error);
          return;
        }

        const racedClient = await client.workspaceClient.findUnique({
          where: { phoneKey },
          select: { id: true },
        });
        if (!racedClient) {
          next(error);
          return;
        }
        await saveFollowUpForExistingClient(
          client,
          racedClient.id,
          interactionData,
          now,
        );
      }

      response.status(202).json({ submitted: true });
    },
  );

  return router;
};
