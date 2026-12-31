import express from "express";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
} from "../src/features/auth/auth.security.js";
import {
  createHomepageAnnouncementAdminRouter,
  createPublicHomepageAnnouncementRouter,
} from "../src/features/workspace/homepage-announcement.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const createTestServer = () => {
  const sessionSecret = randomBytes(48).toString("base64url");
  const config = readConfig({
    ADMIN_USERNAME: "operator",
    ADMIN_PASSWORD_SALT: "a".repeat(32),
    ADMIN_PASSWORD_HASH: "b".repeat(128),
    SESSION_SECRET: sessionSecret,
    NODE_ENV: "test",
    WEB_ORIGINS: "http://127.0.0.1:5173",
  });
  const stored = new Map<string, { value: unknown; updatedAt: Date }>();
  let now = new Date("2026-12-28T08:30:00.000Z");
  const database = {
    appSetting: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        stored.get(where.key) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { key: string };
        create: { value: unknown };
        update: { value: unknown };
      }) => {
        const setting = {
          value: update.value ?? create.value,
          updatedAt: new Date(now),
        };
        stored.set(where.key, setting);
        return setting;
      },
    },
  } as unknown as DatabaseClient;
  const app = express();
  app.use(express.json());
  app.use(
    "/api/public/homepage-announcement",
    createPublicHomepageAnnouncementRouter({
      database,
      now: () => new Date(now),
    }),
  );
  const privateWorkspace = express.Router();
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(createHomepageAnnouncementAdminRouter({ database }));
  app.use("/api/workspace", privateWorkspace);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    server,
    cookie,
    setNow(value: string) {
      now = new Date(value);
    },
    getStored(key = "public-homepage-announcement") {
      return stored.get(key) ?? null;
    },
    async baseUrl() {
      if (!server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.once("listening", resolve);
          server.once("error", reject);
        });
      }
      return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    },
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
};

test("homepage announcement is private to edit, uses Moscow time, and follows expiry behavior", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const publicUrl = `${baseUrl}/api/public/homepage-announcement`;
    const adminUrl = `${baseUrl}/api/workspace/homepage-announcement`;

    const emptyPublic = await fetch(publicUrl);
    assert.equal(emptyPublic.status, 200);
    assert.equal(emptyPublic.headers.get("cache-control"), "no-store");
    assert.equal(emptyPublic.headers.get("referrer-policy"), "no-referrer");
    assert.equal(emptyPublic.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(await emptyPublic.json(), {
      announcement: null,
      holiday: null,
    });

    const denied = await fetch(adminUrl);
    assert.equal(denied.status, 401);

    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const saved = await fetch(adminUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        text: "Скидка на лендинг действует до конца недели.",
        targetLocal: "2026-12-28T12:30",
        afterDeadline: "show-complete",
      }),
    });
    assert.equal(saved.status, 200);
    const savedPayload = (await saved.json()) as {
      announcement: { targetAt: string; enabled: boolean };
    };
    assert.equal(savedPayload.announcement.enabled, true);
    assert.equal(
      savedPayload.announcement.targetAt,
      "2026-12-28T09:30:00.000Z",
    );
    assert.equal(
      (fixture.getStored()?.value as { targetAt: string }).targetAt,
      "2026-12-28T09:30:00.000Z",
    );

    const active = await fetch(publicUrl);
    assert.deepEqual(await active.json(), {
      announcement: {
        text: "Скидка на лендинг действует до конца недели.",
        targetAt: "2026-12-28T09:30:00.000Z",
        completed: false,
        hideAfterDeadline: false,
      },
      holiday: null,
    });

    fixture.setNow("2026-12-28T09:30:00.000Z");
    const completed = await fetch(publicUrl);
    assert.deepEqual(await completed.json(), {
      announcement: {
        text: "Скидка на лендинг действует до конца недели.",
        targetAt: "2026-12-28T09:30:00.000Z",
        completed: true,
        hideAfterDeadline: false,
      },
      holiday: null,
    });

    fixture.setNow("2026-12-28T08:30:00.000Z");
    const hidden = await fetch(adminUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        text: "Скидка на лендинг действует до конца недели.",
        targetLocal: "2026-12-28T12:30",
        afterDeadline: "hide",
      }),
    });
    assert.equal(hidden.status, 200);
    const visibleUntilDeadline = await fetch(publicUrl);
    assert.deepEqual(await visibleUntilDeadline.json(), {
      announcement: {
        text: "Скидка на лендинг действует до конца недели.",
        targetAt: "2026-12-28T09:30:00.000Z",
        completed: false,
        hideAfterDeadline: true,
      },
      holiday: null,
    });

    fixture.setNow("2026-12-28T09:30:00.000Z");
    const hiddenPublic = await fetch(publicUrl);
    assert.deepEqual(await hiddenPublic.json(), {
      announcement: null,
      holiday: null,
    });
  } finally {
    await fixture.close();
  }
});

test("homepage announcement rejects invalid dates and missing active values", async () => {
  const fixture = createTestServer();
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/homepage-announcement`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const invalidDate = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        text: "Текст",
        targetLocal: "2027-02-30T12:00",
        afterDeadline: "show-complete",
      }),
    });
    assert.equal(invalidDate.status, 400);
    assert.equal(fixture.getStored(), null);

    const missingText = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        text: "   ",
        targetLocal: null,
        afterDeadline: "show-complete",
      }),
    });
    assert.equal(missingText.status, 400);
    assert.equal(fixture.getStored(), null);
  } finally {
    await fixture.close();
  }
});

test("holiday presentation is editable and automatically visible only in its Moscow time window", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const publicUrl = `${baseUrl}/api/public/homepage-announcement`;
    const adminUrl = `${baseUrl}/api/workspace/homepage-holiday-presentation`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };

    const defaultSettings = await fetch(adminUrl, { headers });
    assert.equal(defaultSettings.status, 200);
    assert.deepEqual(await defaultSettings.json(), {
      holiday: {
        enabled: true,
        portalEnabled: true,
        bannerText: "С Новым годом!",
        workScheduleText: "",
        faqItems: [],
        startsAt: "2026-12-30T21:00:00.000Z",
        endsAt: "2027-01-14T21:00:00.000Z",
      },
      updatedAt: null,
    });
    assert.deepEqual(await (await fetch(publicUrl)).json(), {
      announcement: null,
      holiday: null,
    });

    const invalidRange = await fetch(adminUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        bannerText: "С Новым годом!",
        workScheduleText: "",
        startsLocal: "2026-12-29T12:00",
        endsLocal: "2026-12-28T12:00",
      }),
    });
    assert.equal(invalidRange.status, 400);
    assert.equal(fixture.getStored("public-holiday-presentation"), null);

    const saved = await fetch(adminUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        enabled: true,
        portalEnabled: true,
        bannerText: "Поздравляю с Новым годом!",
        workScheduleText: "1–2 января — выходные\\nС 3 января: 12:00–17:00 МСК",
        faqItems: [
          {
            id: "31b00000-0000-4000-8000-000000000001",
            question: "Когда можно получить ответ?",
            answer:
              "Напишите владельцу проекта по согласованному каналу связи.",
          },
        ],
        startsLocal: "2026-12-28T12:30",
        endsLocal: "2026-12-29T12:00",
      }),
    });
    assert.equal(saved.status, 200);
    const savedPayload = (await saved.json()) as {
      holiday: {
        startsAt: string;
        endsAt: string;
        faqItems: Array<{ id: string; question: string; answer: string }>;
      };
    };
    assert.equal(savedPayload.holiday.startsAt, "2026-12-28T09:30:00.000Z");
    assert.equal(savedPayload.holiday.endsAt, "2026-12-29T09:00:00.000Z");
    assert.deepEqual(savedPayload.holiday.faqItems, [
      {
        id: "31b00000-0000-4000-8000-000000000001",
        question: "Когда можно получить ответ?",
        answer: "Напишите владельцу проекта по согласованному каналу связи.",
      },
    ]);

    const beforeStart = await fetch(publicUrl);
    assert.deepEqual(await beforeStart.json(), {
      announcement: null,
      holiday: null,
    });

    fixture.setNow("2026-12-28T09:30:00.000Z");
    const active = await fetch(publicUrl);
    assert.deepEqual(await active.json(), {
      announcement: null,
      holiday: {
        bannerText: "Поздравляю с Новым годом!",
        workScheduleText: "1–2 января — выходные\\nС 3 января: 12:00–17:00 МСК",
        startsAt: "2026-12-28T09:30:00.000Z",
        endsAt: "2026-12-29T09:00:00.000Z",
      },
    });

    fixture.setNow("2026-12-29T09:00:00.000Z");
    const disabledAtEnd = await fetch(publicUrl);
    assert.deepEqual(await disabledAtEnd.json(), {
      announcement: null,
      holiday: null,
    });
  } finally {
    await fixture.close();
  }
});
