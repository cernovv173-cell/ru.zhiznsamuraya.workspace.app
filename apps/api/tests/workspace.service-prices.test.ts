import express from "express";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
} from "../src/features/auth/auth.security.js";
import { createServicePricesRouter } from "../src/features/workspace/service-prices.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

type PriceItemRecord = {
  id: string;
  title: string;
  category: string;
  description: string;
  priceKopecks: bigint;
  promotionPriceKopecks: bigint | null;
  promotionEndsOn: Date | null;
  estimatedTime: string;
  active: boolean;
  position: number;
  createdAt: Date;
  updatedAt: Date;
};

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
  const items: PriceItemRecord[] = [];
  const database = {
    workspaceServicePriceItem: {
      findMany: async () => [...items],
      findUnique: async ({ where }: { where: { id: string } }) => {
        const item = items.find((record) => record.id === where.id);
        return item
          ? {
              priceKopecks: item.priceKopecks,
              promotionPriceKopecks: item.promotionPriceKopecks,
            }
          : null;
      },
      create: async ({
        data,
      }: {
        data: Omit<PriceItemRecord, "id" | "createdAt" | "updatedAt">;
      }) => {
        const now = new Date();
        const item = {
          ...data,
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        items.push(item);
        return item;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<PriceItemRecord>;
      }) => {
        const item = items.find((record) => record.id === where.id);
        if (!item)
          throw Object.assign(new Error("Not found"), { code: "P2025" });
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      },
    },
  } as unknown as DatabaseClient;
  const app = express();
  app.use(express.json());
  const privateWorkspace = express.Router();
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(createServicePricesRouter({ database }));
  app.use("/api/workspace", privateWorkspace);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    items,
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

test("service price catalog is private, editable and serializes prices safely", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const catalogUrl = `${baseUrl}/api/workspace/service-prices`;
    const denied = await fetch(catalogUrl);
    assert.equal(denied.status, 401);

    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const invalid = await fetch(catalogUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Лендинг",
        category: "Сайты",
        description: "",
        priceKopecks: "0",
        estimatedTime: "3–5 дней",
        active: true,
        position: 0,
      }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(fixture.items.length, 0);

    const created = await fetch(catalogUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Лендинг на шаблоне",
        category: "Сайты на шаблоне",
        description: "Адаптация готового шаблона",
        priceKopecks: "1500000",
        promotionPriceKopecks: "1250000",
        promotionEndsOn: "2099-01-31",
        estimatedTime: "3–5 рабочих дней",
        active: true,
        position: 0,
      }),
    });
    assert.equal(created.status, 201);
    const createdPayload = (await created.json()) as {
      item: {
        id: string;
        priceKopecks: string;
        promotionPriceKopecks: string | null;
        promotionEndsOn: string | null;
      };
    };
    assert.equal(createdPayload.item.priceKopecks, "1500000");
    assert.equal(createdPayload.item.promotionPriceKopecks, "1250000");
    assert.equal(createdPayload.item.promotionEndsOn, "2099-01-31");
    assert.equal(fixture.items[0]?.priceKopecks, 1_500_000n);
    assert.equal(fixture.items[0]?.promotionPriceKopecks, 1_250_000n);

    const archived = await fetch(`${catalogUrl}/${createdPayload.item.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ active: false }),
    });
    assert.equal(archived.status, 200);
    assert.equal(fixture.items[0]?.active, false);
    assert.equal(fixture.items[0]?.promotionPriceKopecks, 1_250_000n);

    const invalidPromotion = await fetch(
      `${catalogUrl}/${createdPayload.item.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          priceKopecks: "1000000",
          promotionPriceKopecks: "1250000",
          promotionEndsOn: "2099-01-31",
        }),
      },
    );
    assert.equal(invalidPromotion.status, 400);
    assert.equal(fixture.items[0]?.priceKopecks, 1_500_000n);

    const mismatchedPromotionFields = await fetch(
      `${catalogUrl}/${createdPayload.item.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          promotionPriceKopecks: null,
          promotionEndsOn: "2099-01-31",
        }),
      },
    );
    assert.equal(mismatchedPromotionFields.status, 400);

    const list = await fetch(catalogUrl, {
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(list.status, 200);
    const listPayload = (await list.json()) as {
      items: Array<{
        id: string;
        active: boolean;
        priceKopecks: string;
        promotionPriceKopecks: string | null;
        promotionEndsOn: string | null;
      }>;
    };
    assert.equal(listPayload.items[0]?.id, createdPayload.item.id);
    assert.equal(listPayload.items[0]?.active, false);
    assert.equal(listPayload.items[0]?.priceKopecks, "1500000");
    assert.equal(listPayload.items[0]?.promotionPriceKopecks, "1250000");
    assert.equal(listPayload.items[0]?.promotionEndsOn, "2099-01-31");

    const clearedPromotion = await fetch(
      `${catalogUrl}/${createdPayload.item.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          promotionPriceKopecks: null,
          promotionEndsOn: null,
        }),
      },
    );
    assert.equal(clearedPromotion.status, 200);
    assert.equal(fixture.items[0]?.promotionPriceKopecks, null);
    assert.equal(fixture.items[0]?.promotionEndsOn, null);
  } finally {
    await fixture.close();
  }
});
