import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const settingKey = "public-lead-estimate-rules";
const amountSchema = z.string().regex(/^\d{1,16}$/u, "Введите сумму в копейках.");
const daysSchema = z.number().int().min(0).max(365);
const rulesSchema = z.object({
  enabled: z.boolean(),
  baseAmountKopecks: amountSchema.nullable(),
  amountPerPageKopecks: amountSchema.nullable(),
  amountPerFeatureKopecks: amountSchema.nullable(),
  amountPerIntegrationKopecks: amountSchema.nullable(),
  baseWorkDays: daysSchema.nullable(),
  workDaysPerPage: daysSchema.nullable(),
  workDaysPerFeature: daysSchema.nullable(),
  workDaysPerIntegration: daysSchema.nullable(),
});
const updateSchema = rulesSchema;

export type LeadEstimateRules = z.infer<typeof rulesSchema>;
export type LeadBriefCounts = {
  pageCount: number;
  featureCount: number;
  integrationCount: number;
};

export const defaultLeadEstimateRules: LeadEstimateRules = {
  enabled: false,
  baseAmountKopecks: null,
  amountPerPageKopecks: null,
  amountPerFeatureKopecks: null,
  amountPerIntegrationKopecks: null,
  baseWorkDays: null,
  workDaysPerPage: null,
  workDaysPerFeature: null,
  workDaysPerIntegration: null,
};

export const readLeadEstimateRules = async (
  database?: DatabaseClient,
): Promise<LeadEstimateRules> => {
  const setting = await getProjectOperationsDatabase(database).appSetting.findUnique({
    where: { key: settingKey },
    select: { value: true },
  });
  if (!setting) return defaultLeadEstimateRules;
  const parsed = rulesSchema.safeParse(setting.value);
  if (!parsed.success) {
    throw new HttpError(
      500,
      "INVALID_STORED_LEAD_ESTIMATE_RULES",
      "Не удалось прочитать правила предварительной оценки.",
    );
  }
  return parsed.data;
};

export const calculatePreliminaryLeadEstimate = ({
  rules,
  serviceBaseAmountKopecks,
  brief,
}: {
  rules: LeadEstimateRules;
  serviceBaseAmountKopecks: bigint | null;
  brief: LeadBriefCounts;
}) => {
  if (!rules.enabled) return null;
  const baseAmount = serviceBaseAmountKopecks?.toString() ?? rules.baseAmountKopecks;
  const requiredAmounts = [
    rules.amountPerPageKopecks,
    rules.amountPerFeatureKopecks,
    rules.amountPerIntegrationKopecks,
  ];
  const requiredDays = [
    rules.baseWorkDays,
    rules.workDaysPerPage,
    rules.workDaysPerFeature,
    rules.workDaysPerIntegration,
  ];
  if (
    baseAmount === null ||
    requiredAmounts.some((value) => value === null) ||
    requiredDays.some((value) => value === null)
  ) {
    return null;
  }

  const amount =
    BigInt(baseAmount) +
    BigInt(rules.amountPerPageKopecks!) * BigInt(brief.pageCount) +
    BigInt(rules.amountPerFeatureKopecks!) * BigInt(brief.featureCount) +
    BigInt(rules.amountPerIntegrationKopecks!) * BigInt(brief.integrationCount);
  const workDays =
    rules.baseWorkDays! +
    rules.workDaysPerPage! * brief.pageCount +
    rules.workDaysPerFeature! * brief.featureCount +
    rules.workDaysPerIntegration! * brief.integrationCount;

  return { amountKopecks: amount.toString(), workDays };
};

export const createPublicLeadEstimateRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.get("/", async (_request, response) => {
    const rules = await readLeadEstimateRules(database);
    response.setHeader("Cache-Control", "no-store");
    response.json({
      enabled: rules.enabled,
      baseAmountKopecks: rules.baseAmountKopecks,
      amountPerPageKopecks: rules.amountPerPageKopecks,
      amountPerFeatureKopecks: rules.amountPerFeatureKopecks,
      amountPerIntegrationKopecks: rules.amountPerIntegrationKopecks,
      baseWorkDays: rules.baseWorkDays,
      workDaysPerPage: rules.workDaysPerPage,
      workDaysPerFeature: rules.workDaysPerFeature,
      workDaysPerIntegration: rules.workDaysPerIntegration,
      disclaimer:
        "Это предварительный ориентир по указанным данным, а не оферта и не окончательная стоимость. Точную цену и сроки подтвердим после обсуждения задачи.",
    });
  });
  return router;
};

export const createLeadEstimateAdminRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();
  router.get("/lead-estimate-rules", async (_request, response) => {
    response.json({ rules: await readLeadEstimateRules(database) });
  });
  router.put(
    "/lead-estimate-rules",
    validateRequest({ body: updateSchema }),
    async (_request, response) => {
      const rules = response.locals.input.body as LeadEstimateRules;
      if (rules.enabled) {
        const required = [
          rules.baseAmountKopecks,
          rules.amountPerPageKopecks,
          rules.amountPerFeatureKopecks,
          rules.amountPerIntegrationKopecks,
          rules.baseWorkDays,
          rules.workDaysPerPage,
          rules.workDaysPerFeature,
          rules.workDaysPerIntegration,
        ];
        if (required.some((value) => value === null)) {
          throw new HttpError(
            400,
            "INCOMPLETE_LEAD_ESTIMATE_RULES",
            "Чтобы включить оценку, заполните базовую сумму, ставки и сроки для всех пунктов брифа.",
          );
        }
      }
      const setting = await getProjectOperationsDatabase(database).appSetting.upsert({
        where: { key: settingKey },
        create: { key: settingKey, value: rules },
        update: { value: rules },
        select: { value: true },
      });
      const parsed = rulesSchema.safeParse(setting.value);
      if (!parsed.success) {
        throw new HttpError(
          500,
          "INVALID_STORED_LEAD_ESTIMATE_RULES",
          "Не удалось сохранить правила предварительной оценки.",
        );
      }
      response.json({ rules: parsed.data });
    },
  );
  return router;
};
