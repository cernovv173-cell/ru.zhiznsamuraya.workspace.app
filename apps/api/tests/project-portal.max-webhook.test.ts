import express from "express";
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
} from "../src/features/auth/auth.security.js";
import {
  createProjectPortalMaxAdminRouter,
  createPublicMaxPortalWebhookRouter,
} from "../src/features/workspace/project-portal.max.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";

const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: "a".repeat(32),
  ADMIN_PASSWORD_HASH: "b".repeat(128),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  AMAZI_PUBLIC_URL: "https://site.example",
  MAX_BOT_TOKEN: "test-max-token",
  AMAZI_PROXY_URL: "https://proxy.example",
  AMAZI_PROXY_KEY: "test-proxy-key",
  NODE_ENV: "test",
});

const settingClientKey = (clientId: string) => `max_portal_client:${clientId}`;
const settingUserKey = (userId: string) => `max_portal_user:${userId}`;
const settingRequestKey = (projectId: string) =>
  `max_portal_link_request:${projectId}`;

const createFixture = (paired = true) => {
  const clientId = randomUUID();
  const projectId = randomUUID();
  const userId = "4512";
  const portalToken = "p".repeat(32);
  const shareExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const project = { id: projectId, clientId, title: "Сайт мастерской" };
  const settings = new Map<string, unknown>();
  if (paired) {
    settings.set(settingClientKey(clientId), { maxUserId: userId });
    settings.set(settingUserKey(userId), { clientId });
  }
  const appSetting = {
    findUnique: async ({ where }: { where: { key: string } }) => {
      const value = settings.get(where.key);
      return value === undefined ? null : { value };
    },
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { key: string };
      create: { value: unknown };
      update: { value: unknown };
    }) => {
      const value = settings.has(where.key) ? update.value : create.value;
      settings.set(where.key, value);
      return { key: where.key, value };
    },
    deleteMany: async ({ where }: { where: { key: string } }) => ({
      count: Number(settings.delete(where.key)),
    }),
  };
  const workspaceProject = {
    findUnique: async ({ where }: { where: { id: string } }) =>
      where.id === projectId ? project : null,
    findMany: async ({ where }: { where: { clientId: string } }) =>
      where.clientId === clientId ? [project] : [],
  };
  const workspaceProjectPortalShare = {
    findFirst: async ({
      where,
    }: {
      where: { projectId: string; tokenHash: string; expiresAt: { gt: Date } };
    }) =>
      where.projectId === projectId &&
      where.tokenHash ===
        createHash("sha256").update(portalToken).digest("hex") &&
      shareExpiresAt > where.expiresAt.gt
        ? { expiresAt: shareExpiresAt }
        : null,
  };
  const database = {
    appSetting,
    workspaceProject,
    workspaceProjectPortalShare,
    $transaction: async <T>(
      callback: (
        transaction: typeof appSetting & typeof workspaceProject,
      ) => Promise<T>,
    ) => callback({ ...appSetting, ...workspaceProject }),
  } as unknown as DatabaseClient;

  return {
    database,
    settings,
    clientId,
    projectId,
    userId,
    project,
    portalToken,
  };
};

const withServer = async <T>(
  database: DatabaseClient,
  maxApiCalls: Array<{ method: string; path: string; body?: unknown }>,
  run: (baseUrl: string) => Promise<T>,
) => {
  const app = express();
  app.use(express.json());
  app.use(
    "/api/public/portals",
    createPublicMaxPortalWebhookRouter({
      database,
      config,
      maxApiRequest: async ({ method, path, body }) => {
        maxApiCalls.push({ method, path, body });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    return await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
};

const webhookSecret = createHmac("sha256", config.auth.sessionSecret)
  .update("max-project-portal-webhook-v1")
  .digest("base64url");

const sendUpdate = (baseUrl: string, update: Record<string, unknown>) =>
  fetch(`${baseUrl}/api/public/portals/max/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-max-bot-api-secret": webhookSecret,
    },
    body: JSON.stringify(update),
  });

test("MAX client can request a new project link and receives an idempotent confirmation", async () => {
  const fixture = createFixture();
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];

  await withServer(fixture.database, calls, async (baseUrl) => {
    const menuResponse = await sendUpdate(baseUrl, {
      update_type: "message_callback",
      callback: {
        callback_id: "callback-menu-1",
        payload: "request_link",
        user: { user_id: Number(fixture.userId) },
      },
    });
    assert.equal(menuResponse.status, 200);
    const menuCall = calls.at(-1);
    assert.equal(menuCall?.path, "/answers?callback_id=callback-menu-1");
    const menuBody = menuCall?.body as {
      message: {
        text: string;
        attachments: Array<{
          payload: { buttons: Array<Array<{ payload?: string }>> };
        }>;
      };
    };
    assert.match(
      menuBody.message.text,
      /по какому проекту нужна новая временная ссылка/iu,
    );
    assert.equal(
      menuBody.message.attachments[0]?.payload.buttons[0]?.[0]?.payload,
      `request_project:${fixture.projectId}`,
    );

    const requestResponse = await sendUpdate(baseUrl, {
      update_type: "message_callback",
      callback: {
        callback_id: "callback-project-1",
        payload: `request_project:${fixture.projectId}`,
        user: { user_id: Number(fixture.userId) },
      },
    });
    assert.equal(requestResponse.status, 200);
    const request = fixture.settings.get(
      settingRequestKey(fixture.projectId),
    ) as {
      requestId: string;
      requestedAt: string;
    };
    assert.match(request.requestId, /^[0-9a-f-]{36}$/iu);
    assert.ok(Number.isFinite(Date.parse(request.requestedAt)));
    const confirmation = calls.at(-1)?.body as { message: { text: string } };
    assert.match(confirmation.message.text, /передан администратору/iu);
    assert.match(confirmation.message.text, /Сайт мастерской/u);

    const repeatedResponse = await sendUpdate(baseUrl, {
      update_type: "message_callback",
      callback: {
        callback_id: "callback-project-repeat",
        payload: `request_project:${fixture.projectId}`,
        user: { user_id: Number(fixture.userId) },
      },
    });
    assert.equal(repeatedResponse.status, 200);
    const repeatedRequest = fixture.settings.get(
      settingRequestKey(fixture.projectId),
    );
    assert.deepEqual(repeatedRequest, request);
    const repeatedConfirmation = calls.at(-1)?.body as {
      message: { text: string };
    };
    assert.match(
      repeatedConfirmation.message.text,
      /уже передан администратору/iu,
    );
  });
});

test("unlinked MAX users cannot submit a project link request", async () => {
  const fixture = createFixture(false);
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];

  await withServer(fixture.database, calls, async (baseUrl) => {
    const response = await sendUpdate(baseUrl, {
      update_type: "message_callback",
      callback: {
        callback_id: "callback-unlinked",
        payload: "request_link",
        user: { user_id: Number(fixture.userId) },
      },
    });

    assert.equal(response.status, 200);
    assert.equal(
      fixture.settings.has(settingRequestKey(fixture.projectId)),
      false,
    );
    const message = calls.at(-1)?.body as { message: { text: string } };
    assert.match(message.message.text, /одноразовое приглашение/iu);
  });
});

test("starting the bot shows the main menu and links to the existing project request form", async () => {
  const fixture = createFixture();
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];

  await withServer(fixture.database, calls, async (baseUrl) => {
    const response = await sendUpdate(baseUrl, {
      update_type: "bot_started",
      user: { user_id: Number(fixture.userId) },
    });

    assert.equal(response.status, 200);
    const call = calls.at(-1);
    assert.equal(call?.path, `/messages?user_id=${fixture.userId}`);
    const message = call?.body as {
      text: string;
      attachments: Array<{
        payload: { buttons: Array<Array<{ text: string; url?: string }>> };
      }>;
    };
    assert.match(message.text, /меню проекта/iu);
    const buttons = message.attachments[0]?.payload.buttons.flat() ?? [];
    const projectButton = buttons.find(
      (button) => button.text === "Создать новый проект",
    );
    assert.equal(
      projectButton?.url,
      "https://site.example/request?utm_source=max",
    );
  });
});

test("FAQ callback returns the matching published answer", async () => {
  const fixture = createFixture();
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];

  await withServer(fixture.database, calls, async (baseUrl) => {
    const response = await sendUpdate(baseUrl, {
      update_type: "message_callback",
      callback: {
        callback_id: "callback-faq-price",
        payload: "faq:price",
        user: { user_id: Number(fixture.userId) },
      },
    });

    assert.equal(response.status, 200);
    assert.equal(calls.at(-1)?.path, "/answers?callback_id=callback-faq-price");
    const answer = calls.at(-1)?.body as { message: { text: string } };
    assert.match(answer.message.text, /Почему цена указана/iu);
    assert.match(answer.message.text, /Это стартовый ориентир из прайса/iu);
  });
});

test("MAX webhook setup upgrades the existing app subscription for menu events", async () => {
  const fixture = createFixture();
  const callbackUrl = "https://site.example/api/public/portals/max/webhook";
  fixture.settings.set("max_project_portal_webhook", {
    callbackUrl,
    tokenFingerprint: createHash("sha256")
      .update("test-max-token")
      .digest("hex"),
    botUsername: "samurai_bot",
  });
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  const app = express();
  app.use(express.json());
  app.use(
    "/api/workspace",
    createProjectPortalMaxAdminRouter({
      database: fixture.database,
      config,
      maxApiRequest: async ({ method, path, body }) => {
        calls.push({ method, path, body });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const session = createAdminSessionToken(config.auth.sessionSecret);
    const cookie = createAdminCookie(session, config.auth.secureCookies).split(
      ";",
    )[0];
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/workspace/max/webhook/setup`,
      {
        method: "POST",
        headers: { Cookie: cookie ?? "" },
      },
    );

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ready: true,
      botUsername: "samurai_bot",
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method, "POST");
    assert.equal(calls[0]?.path, "/subscriptions");
    const subscription = calls[0]?.body as { update_types: string[] };
    assert.deepEqual(subscription.update_types, [
      "bot_started",
      "message_created",
      "message_callback",
    ]);
    assert.deepEqual(
      (
        fixture.settings.get("max_project_portal_webhook") as {
          updateTypes: string[];
        }
      ).updateTypes,
      subscription.update_types,
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("admin can see a MAX link request and clears it only after sending a valid link", async () => {
  const fixture = createFixture();
  const callbackUrl = "https://site.example/api/public/portals/max/webhook";
  fixture.settings.set("max_project_portal_webhook", {
    callbackUrl,
    tokenFingerprint: createHash("sha256")
      .update("test-max-token")
      .digest("hex"),
    botUsername: "samurai_bot",
    updateTypes: ["bot_started", "message_created", "message_callback"],
  });
  fixture.settings.set(settingRequestKey(fixture.projectId), {
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
  });
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  const app = express();
  app.use(express.json());
  app.use(
    "/api/workspace",
    createProjectPortalMaxAdminRouter({
      database: fixture.database,
      config,
      maxApiRequest: async ({ method, path, body }) => {
        calls.push({ method, path, body });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const session = createAdminSessionToken(config.auth.sessionSecret);
    const cookie = createAdminCookie(session, config.auth.secureCookies).split(
      ";",
    )[0];
    const baseUrl = `http://127.0.0.1:${address.port}/api/workspace`;
    const headers = { Cookie: cookie ?? "" };
    const statusResponse = await fetch(
      `${baseUrl}/projects/${fixture.projectId}/portal/max/status`,
      { headers },
    );
    assert.equal(statusResponse.status, 200);
    const status = (await statusResponse.json()) as {
      linkRequest: { requestedAt: string } | null;
    };
    assert.ok(status.linkRequest?.requestedAt);

    const sendResponse = await fetch(
      `${baseUrl}/projects/${fixture.projectId}/portal/max/send`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ token: fixture.portalToken }),
      },
    );
    assert.equal(sendResponse.status, 202);
    assert.deepEqual(await sendResponse.json(), { sent: true });
    assert.equal(calls.length, 1);
    assert.match(calls[0]?.path ?? "", /^\/messages\?user_id=4512$/u);
    assert.equal(
      fixture.settings.has(settingRequestKey(fixture.projectId)),
      false,
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
