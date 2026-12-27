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
  let stored: { value: unknown; updatedAt: Date } | null = null;
  let now = new Date("2026-12-28T08:30:00.000Z");
  const database = {
    appSetting: {
      findUnique: async () => stored,
      upsert: async ({
        create,
        update,
      }: {
        create: { value: unknown };
        update: { value: unknown };
      }) => {
        stored = {
          value: update.value ?? create.value,
          updatedAt: new Date(now),
        };
        return stored;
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
    getStored() {
      return stored;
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
    assert.deepEqual(await emptyPublic.json(), { announcement: null });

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
    });

    fixture.setNow("2026-12-28T09:30:00.000Z");
    const hiddenPublic = await fetch(publicUrl);
    assert.deepEqual(await hiddenPublic.json(), { announcement: null });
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
