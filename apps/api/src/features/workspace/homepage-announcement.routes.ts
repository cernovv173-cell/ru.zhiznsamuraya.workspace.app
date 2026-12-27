import { Router } from "express";
import { z } from "zod";

import type { DatabaseClient } from "../../lib/database/database.js";
import { HttpError } from "../../lib/http/http-error.js";
import { validateRequest } from "../../lib/http/validate-request.js";
import { getProjectOperationsDatabase } from "./project-operations.shared.js";

const settingKey = "public-homepage-announcement";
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

type AnnouncementValue = z.infer<typeof announcementValueSchema>;
type AfterDeadline = z.infer<typeof afterDeadlineSchema>;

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
    const { announcement } = await readAnnouncement(database);
    if (!announcement.enabled || !announcement.text || !announcement.targetAt) {
      response.json({ announcement: null });
      return;
    }

    const completed = Date.parse(announcement.targetAt) <= now().getTime();
    if (completed && announcement.afterDeadline === "hide") {
      response.json({ announcement: null });
      return;
    }

    response.json({
      announcement: {
        text: announcement.text,
        targetAt: announcement.targetAt,
        completed,
        hideAfterDeadline: announcement.afterDeadline === "hide",
      },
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
