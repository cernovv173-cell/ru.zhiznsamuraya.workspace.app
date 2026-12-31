import express from "express";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createPublicServicePricesRouter,
  isPromotionActive,
} from "../src/features/workspace/public-service-prices.routes.js";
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

const activeItem: PriceItemRecord = {
  id: "private-id",
  title: "Лендинг на шаблоне · до 6–8 блоков",
  category: "Сайты на шаблоне",
  description: "Адаптация шаблона и проверка мобильной версии.",
  priceKopecks: 1_500_000n,
  promotionPriceKopecks: 1_250_000n,
  promotionEndsOn: new Date("2099-01-31T00:00:00.000Z"),
  estimatedTime: "3–5 рабочих дней",
  active: true,
  position: 1,
  createdAt: new Date("2026-12-27T00:00:00.000Z"),
  updatedAt: new Date("2026-12-27T00:00:00.000Z"),
};

const createTestServer = () => {
  let findManyArgs: unknown;
  const database = {
    workspaceServicePriceItem: {
      findMany: async (args: unknown) => {
        findManyArgs = args;
        return [activeItem];
      },
    },
  } as unknown as DatabaseClient;
  const app = express();
  app.use(
    "/api/public/service-prices",
    createPublicServicePricesRouter({ database }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");

  return {
    server,
    getFindManyArgs: () => findManyArgs,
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

test("public service prices expose only active catalog fields without authentication", async () => {
  const fixture = createTestServer();
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/public/service-prices`,
    );

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(fixture.getFindManyArgs(), {
      where: { active: true },
      select: {
        id: true,
        title: true,
        category: true,
        description: true,
        priceKopecks: true,
        promotionPriceKopecks: true,
        promotionEndsOn: true,
        estimatedTime: true,
      },
      orderBy: [{ position: "asc" }, { category: "asc" }, { title: "asc" }],
    });
    assert.deepEqual(await response.json(), {
      items: [
        {
          id: activeItem.id,
          title: activeItem.title,
          category: activeItem.category,
          description: activeItem.description,
          priceKopecks: "1500000",
          promotionPriceKopecks: "1250000",
          promotionEndsOn: "2099-01-31",
          estimatedTime: activeItem.estimatedTime,
        },
      ],
    });
  } finally {
    await fixture.close();
  }
});

test("promotions remain active through the final Moscow calendar day", () => {
  const endDate = new Date("2027-01-31T00:00:00.000Z");

  assert.equal(
    isPromotionActive(endDate, new Date("2027-01-31T20:59:59.999Z")),
    true,
  );
  assert.equal(
    isPromotionActive(endDate, new Date("2027-01-31T21:00:00Z")),
    false,
  );
  assert.equal(
    isPromotionActive(null, new Date("2027-01-01T00:00:00Z")),
    false,
  );
});
