import express from "express";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
  requireWorkspaceRole,
} from "../src/features/auth/auth.security.js";
import {
  createWorkspacePromotionsRouter,
  defaultWorkspacePromotions,
} from "../src/features/workspace/promotions.routes.js";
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
          updatedAt: new Date(),
        };
        stored.set(where.key, setting);
        return setting;
      },
    },
  } as unknown as DatabaseClient;
  const app = express();
  app.use(express.json());
  const privateWorkspace = express.Router();
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(requireWorkspaceRole());
  privateWorkspace.use(createWorkspacePromotionsRouter({ database }));
  app.use("/api/workspace", privateWorkspace);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    stored,
    server,
    cookie,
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

test("promotions are private, start with the three offers, and persist edits", async () => {
  const fixture = createTestServer();
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/promotions`;
    const denied = await fetch(url);
    assert.equal(denied.status, 401);

    const headers = { Cookie: fixture.cookie };
    const defaultsResponse = await fetch(url, { headers });
    assert.equal(defaultsResponse.status, 200);
    const defaults = (await defaultsResponse.json()) as {
      promotions: typeof defaultWorkspacePromotions;
      updatedAt: string | null;
    };
    assert.deepEqual(defaults.promotions, defaultWorkspacePromotions);
    assert.equal(defaults.updatedAt, null);

    const updatedPromotions = defaultWorkspacePromotions.map((promotion) =>
      promotion.id === defaultWorkspacePromotions[0]?.id
        ? { ...promotion, conditions: "Обновлённые условия акции." }
        : promotion,
    );
    const savedResponse = await fetch(url, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ promotions: updatedPromotions }),
    });
    assert.equal(savedResponse.status, 200);
    const saved = (await savedResponse.json()) as {
      promotions: typeof defaultWorkspacePromotions;
      updatedAt: string;
    };
    assert.deepEqual(saved.promotions, updatedPromotions);
    assert.ok(saved.updatedAt);
    assert.deepEqual(
      fixture.stored.get("workspace-promotions")?.value,
      updatedPromotions,
    );

    const reloadedResponse = await fetch(url, { headers });
    assert.deepEqual(
      (await reloadedResponse.json()).promotions,
      updatedPromotions,
    );
  } finally {
    await fixture.close();
  }
});

test("promotions reject empty fields and duplicate IDs without writing", async () => {
  const fixture = createTestServer();
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/promotions`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const invalidField = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        promotions: [{ ...defaultWorkspacePromotions[0], title: "   " }],
      }),
    });
    assert.equal(invalidField.status, 400);
    assert.equal(fixture.stored.has("workspace-promotions"), false);

    const duplicateId = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        promotions: [
          defaultWorkspacePromotions[0],
          defaultWorkspacePromotions[0],
        ],
      }),
    });
    assert.equal(duplicateId.status, 400);
    assert.equal(fixture.stored.has("workspace-promotions"), false);
  } finally {
    await fixture.close();
  }
});
