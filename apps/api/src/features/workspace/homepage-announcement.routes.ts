import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const settingKey = "public-homepage-announcement";
const holidaySettingKey = "public-holiday-presentation";
const timeZone = "Europe/Moscow";
const afterDeadlineSchema = z.enum(["show-complete", "hide"]);
const announcementValueSchema = z.object({
  enabled: z.boolean(),
  text: z.string().trim().max(800),
  targetAt: z
    .string()
    .refine((value) => Number.isFinite(Date.parse(value)))
    .nullable(),
  afterDeadline: afterDeadlineSchema,
});
const holidayFaqItemSchema = z.object({
  id: z.uuid(),
  question: z.string().trim().min(1).max(180),
  answer: z.string().trim().min(1).max(1500),
});
const holidayFaqItemsSchema = z.array(holidayFaqItemSchema).max(12).default([]);
const updateBodySchema = z
  .object({
    enabled: z.boolean(),
    text: z.string().trim().max(800),
    targetLocal: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u)
      .nullable(),
    afterDeadline: afterDeadlineSchema,
  })
  .superRefine((input, context) => {
    if (input.enabled && !input.text) {
      context.addIssue({
        code: "custom",
        path: ["text"],
        message: "Введите текст вывески.",
      });
    }
    if (input.enabled && !input.targetLocal) {
      context.addIssue({
        code: "custom",
        path: ["targetLocal"],
        message: "Укажите дату и время окончания.",
      });
    }
  });

const holidayPresentationValueSchema = z.object({
  enabled: z.boolean(),
  portalEnabled: z.boolean().default(true),
  bannerText: z.string().trim().max(240),
  workScheduleText: z.string().trim().max(1000),
  faqItems: holidayFaqItemsSchema,
  startsAt: z
    .string()
    .refine((value) => Number.isFinite(Date.parse(value)))
    .nullable(),
  endsAt: z
    .string()
    .refine((value) => Number.isFinite(Date.parse(value)))
    .nullable(),
});
const holidayPresentationUpdateSchema = z
  .object({
    enabled: z.boolean(),
    portalEnabled: z.boolean().default(true),
    bannerText: z.string().trim().max(240),
    workScheduleText: z.string().trim().max(1000),
    faqItems: holidayFaqItemsSchema,
    startsLocal: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u)
      .nullable(),
    endsLocal: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u)
      .nullable(),
  })
  .superRefine((input, context) => {
    if (input.enabled && !input.bannerText) {
      context.addIssue({
        code: "custom",
        path: ["bannerText"],
        message: "Введите текст праздничной плашки.",
      });
    }
    if (input.enabled && !input.startsLocal) {
      context.addIssue({
        code: "custom",
        path: ["startsLocal"],
        message: "Укажите дату начала показа.",
      });
    }
    if (input.enabled && !input.endsLocal) {
      context.addIssue({
        code: "custom",
        path: ["endsLocal"],
        message: "Укажите дату отключения.",
      });
    }
    if (
      input.enabled &&
      input.startsLocal &&
      input.endsLocal &&
      input.startsLocal >= input.endsLocal
    ) {
      context.addIssue({
        code: "custom",
        path: ["endsLocal"],
        message: "Дата отключения должна быть позже даты начала.",
      });
    }
  });

type AnnouncementValue = z.infer<typeof announcementValueSchema>;
type AfterDeadline = z.infer<typeof afterDeadlineSchema>;
type HolidayPresentationValue = z.infer<typeof holidayPresentationValueSchema>;

const defaultAnnouncement: AnnouncementValue = {
  enabled: false,
  text: "",
  targetAt: null,
  afterDeadline: "show-complete",
};

const formatMoscowWallTime = (timestamp: number) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

export const moscowLocalDateTimeToIso = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/u.exec(value);
  if (!match) {
    throw new HttpError(
      400,
      "INVALID_ANNOUNCEMENT_TIME",
      "Укажите корректные дату и время по Москве.",
    );
  }

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const desiredWallTime = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(desiredWallTime);
  if (
    year < 1000 ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new HttpError(
      400,
      "INVALID_ANNOUNCEMENT_TIME",
      "Укажите корректные дату и время по Москве.",
    );
  }

  let timestamp = desiredWallTime;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const [wallDate, wallTime] = formatMoscowWallTime(timestamp).split("T");
    if (!wallDate || !wallTime) break;
    const [wallYear, wallMonth, wallDay] = wallDate.split("-").map(Number);
    const [wallHour, wallMinute] = wallTime.split(":").map(Number);
    const representedWallTime = Date.UTC(
      wallYear!,
      wallMonth! - 1,
      wallDay!,
      wallHour!,
      wallMinute!,
    );
    const correction = desiredWallTime - representedWallTime;
    if (correction === 0) break;
    timestamp += correction;
  }

  if (formatMoscowWallTime(timestamp) !== value) {
    throw new HttpError(
      400,
      "INVALID_ANNOUNCEMENT_TIME",
      "Укажите корректные дату и время по Москве.",
    );
  }
  return new Date(timestamp).toISOString();
};

const defaultHolidayPresentation: HolidayPresentationValue = {
  enabled: true,
  portalEnabled: true,
  bannerText: "С Новым годом!",
  workScheduleText: "",
  faqItems: [],
  startsAt: "2026-12-30T21:00:00.000Z",
  endsAt: "2027-01-14T21:00:00.000Z",
};

const readHolidayPresentation = async (database?: DatabaseClient) => {
  const client = getProjectOperationsDatabase(database);
  const setting = await client.appSetting.findUnique({
    where: { key: holidaySettingKey },
    select: { value: true, updatedAt: true },
  });
  if (!setting) return { holiday: defaultHolidayPresentation, updatedAt: null };

  const parsed = holidayPresentationValueSchema.safeParse(setting.value);
  if (!parsed.success) {
    throw new HttpError(
      500,
      "INVALID_STORED_HOLIDAY_PRESENTATION",
      "Не удалось прочитать праздничные настройки сайта.",
    );
  }
  return { holiday: parsed.data, updatedAt: setting.updatedAt.toISOString() };
};

export const getActiveHolidayPortalPresentation = async (
  database?: DatabaseClient,
  now = new Date(),
) => {
  const { holiday } = await readHolidayPresentation(database);
  const currentTime = now.getTime();
  const holidayIsActive =
    holiday.portalEnabled &&
    holiday.enabled &&
    Boolean(holiday.bannerText) &&
    Boolean(holiday.startsAt) &&
    Boolean(holiday.endsAt) &&
    Date.parse(holiday.startsAt ?? "") <= currentTime &&
    currentTime < Date.parse(holiday.endsAt ?? "");

  if (!holidayIsActive) return null;
  return {
    bannerText: holiday.bannerText,
    faqItems: holiday.faqItems,
  };
};

const readAnnouncement = async (database?: DatabaseClient) => {
  const client = getProjectOperationsDatabase(database);
  const setting = await client.appSetting.findUnique({
    where: { key: settingKey },
    select: { value: true, updatedAt: true },
  });
  if (!setting) return { announcement: defaultAnnouncement, updatedAt: null };

  const parsed = announcementValueSchema.safeParse(setting.value);
  if (!parsed.success) {
    throw new HttpError(
      500,
      "INVALID_STORED_ANNOUNCEMENT",
      "Не удалось прочитать настройки вывески.",
    );
  }
  return {
    announcement: parsed.data,
    updatedAt: setting.updatedAt.toISOString(),
  };
};

export const createPublicHomepageAnnouncementRouter = ({
  database,
  now = () => new Date(),
}: {
  readonly database?: DatabaseClient;
  readonly now?: () => Date;
}): Router => {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.get("/", async (_request, response) => {
    const [{ announcement }, { holiday }] = await Promise.all([
      readAnnouncement(database),
      readHolidayPresentation(database),
    ]);
    const announcementIsComplete =
      announcement.enabled &&
      Boolean(announcement.text) &&
      Boolean(announcement.targetAt) &&
      Date.parse(announcement.targetAt ?? "") <= now().getTime();
    const publicAnnouncement =
      !announcement.enabled || !announcement.text || !announcement.targetAt
        ? null
        : announcementIsComplete && announcement.afterDeadline === "hide"
          ? null
          : {
              text: announcement.text,
              targetAt: announcement.targetAt,
              completed: announcementIsComplete,
              hideAfterDeadline: announcement.afterDeadline === "hide",
            };
    const currentTime = now().getTime();
    const holidayIsActive =
      holiday.enabled &&
      Boolean(holiday.bannerText) &&
      Boolean(holiday.startsAt) &&
      Boolean(holiday.endsAt) &&
      Date.parse(holiday.startsAt ?? "") <= currentTime &&
      currentTime < Date.parse(holiday.endsAt ?? "");

    response.json({
      announcement: publicAnnouncement,
      holiday: holidayIsActive
        ? {
            bannerText: holiday.bannerText,
            workScheduleText: holiday.workScheduleText,
            startsAt: holiday.startsAt,
            endsAt: holiday.endsAt,
          }
        : null,
    });
  });

  return router;
};

export const createHomepageAnnouncementAdminRouter = ({
  database,
}: {
  readonly database?: DatabaseClient;
}): Router => {
  const router = Router();

  router.get("/homepage-announcement", async (_request, response) => {
    response.json(await readAnnouncement(database));
  });

  router.get("/homepage-holiday-presentation", async (_request, response) => {
    response.json(await readHolidayPresentation(database));
  });

  router.put(
    "/homepage-holiday-presentation",
    validateRequest({ body: holidayPresentationUpdateSchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof holidayPresentationUpdateSchema
      >;
      const value: HolidayPresentationValue = {
        enabled: input.enabled,
        portalEnabled: input.portalEnabled,
        bannerText: input.bannerText,
        workScheduleText: input.workScheduleText,
        faqItems: input.faqItems,
        startsAt: input.startsLocal
          ? moscowLocalDateTimeToIso(input.startsLocal)
          : null,
        endsAt: input.endsLocal
          ? moscowLocalDateTimeToIso(input.endsLocal)
          : null,
      };
      const client = getProjectOperationsDatabase(database);
      const setting = await client.appSetting.upsert({
        where: { key: holidaySettingKey },
        create: { key: holidaySettingKey, value },
        update: { value },
        select: { value: true, updatedAt: true },
      });
      const parsed = holidayPresentationValueSchema.safeParse(setting.value);
      if (!parsed.success) {
        throw new HttpError(
          500,
          "INVALID_STORED_HOLIDAY_PRESENTATION",
          "Не удалось сохранить праздничные настройки сайта.",
        );
      }
      response.json({
        holiday: parsed.data,
        updatedAt: setting.updatedAt.toISOString(),
      });
    },
  );

  router.put(
    "/homepage-announcement",
    validateRequest({ body: updateBodySchema }),
    async (_request, response) => {
      const input = response.locals.input.body as z.infer<
        typeof updateBodySchema
      >;
      const targetAt = input.targetLocal
        ? moscowLocalDateTimeToIso(input.targetLocal)
        : null;
      const value: AnnouncementValue = {
        enabled: input.enabled,
        text: input.text,
        targetAt,
        afterDeadline: input.afterDeadline as AfterDeadline,
      };
      const client = getProjectOperationsDatabase(database);
      const setting = await client.appSetting.upsert({
        where: { key: settingKey },
        create: { key: settingKey, value },
        update: { value },
        select: { value: true, updatedAt: true },
      });
      const parsed = announcementValueSchema.safeParse(setting.value);
      if (!parsed.success) {
        throw new HttpError(
          500,
          "INVALID_STORED_ANNOUNCEMENT",
          "Не удалось сохранить настройки вывески.",
        );
      }
      response.json({
        announcement: parsed.data,
        updatedAt: setting.updatedAt.toISOString(),
      });
    },
  );

  return router;
};
