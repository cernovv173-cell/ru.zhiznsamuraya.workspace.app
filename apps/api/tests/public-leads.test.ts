import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import pino from "pino";

import { createApp } from "../src/app.js";
import { readConfig } from "../src/lib/config.js";
import type { Database } from "../src/lib/database/database.js";

type StoredClient = {
  id: string;
  name: string;
  phone: string;
  phoneKey: string;
  company: string;
  email: string;
  website: string;
  address: string;
  source: string;
  contactPreference: "PHONE" | "EMAIL" | "TELEGRAM" | "WHATSAPP" | "OTHER";
  status: "LEAD" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  notes: string;
  nextContactAction: string;
  nextContactAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredInteraction = {
  id: string;
  clientId: string;
  type: "CALL" | "MESSAGE" | "MEETING" | "OTHER";
  channel: "PHONE" | "EMAIL" | "TELEGRAM" | "WHATSAPP" | "IN_PERSON" | "OTHER";
  summary: string;
  occurredAt: Date;
  servicePriceItemId: string | null;
  serviceTitleSnapshot: string | null;
  brief: Record<string, unknown>;
  preliminaryAmountKopecks: bigint | null;
  preliminaryWorkDays: number | null;
  clientMutationId?: string | null;
  createdAt: Date;
};

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const salt = randomBytes(16);
const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: salt.toString("hex"),
  ADMIN_PASSWORD_HASH: scryptSync(
    "public-lead-test-password",
    salt,
    64,
    SCRYPT_OPTIONS,
  ).toString("hex"),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

const createMemoryDatabase = (seed: StoredClient[] = []) => {
  const clients = [...seed];
  const interactions: StoredInteraction[] = [];
  const duplicateError = () =>
    Object.assign(new Error("Unique constraint"), { code: "P2002" });
  const databaseClient = {
    workspaceClient: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; phoneKey?: string };
      }) => {
        const client = clients.find(
          (record) =>
            (where.id !== undefined && record.id === where.id) ||
            (where.phoneKey !== undefined &&
              record.phoneKey === where.phoneKey),
        );
        return client ? { id: client.id } : null;
      },
      create: async ({
        data,
      }: {
        data: Omit<StoredClient, "id" | "createdAt" | "updatedAt">;
      }) => {
        if (clients.some((client) => client.phoneKey === data.phoneKey)) {
          throw duplicateError();
        }
        const now = new Date();
        const client: StoredClient = {
          id: randomUUID(),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        clients.push(client);
        return { id: client.id };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredClient>;
      }) => {
        const client = clients.find((record) => record.id === where.id);
        assert.ok(client);
        Object.assign(client, data, { updatedAt: new Date() });
        return { id: client.id };
      },
    },
    appSetting: {
      findUnique: async () => null,
    },
    workspaceServicePriceItem: {
      findFirst: async () => null,
    },
    workspaceClientInteraction: {
      findUnique: async () => null,
      create: async ({
        data,
      }: {
        data: Omit<StoredInteraction, "id" | "createdAt">;
      }) => {
        const interaction: StoredInteraction = {
          id: randomUUID(),
          ...data,
          createdAt: new Date(),
        };
        interactions.push(interaction);
        return interaction;
      },
    },
  };
  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      ...databaseClient,
      $transaction: async <T>(
        callback: (transaction: typeof databaseClient) => Promise<T>,
      ) => callback(databaseClient),
    },
  } as unknown as Database;

  return { database, clients, interactions };
};

const withServer = async <T>(
  database: Database,
  run: (baseUrl: string) => Promise<T>,
) => {
  const app = createApp({ config, database, logger: pino({ enabled: false }) });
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

const makeBody = (overrides: Record<string, unknown> = {}) => ({
  name: "Ирина Петрова",
  phone: "+7 977 616-06-22",
  task: "Нужен сайт-визитка для моей студии.",
  consent: true,
  website: "",
  ...overrides,
});

test("public inquiry creates a website-sourced lead without admin auth and returns no client data", async () => {
  const { database, clients, interactions } = createMemoryDatabase();

  await withServer(database, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeBody()),
    });

    assert.equal(response.status, 202);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { submitted: true });
    assert.equal(clients.length, 1);
    assert.equal(clients[0]?.name, "Ирина Петрова");
    assert.equal(clients[0]?.phoneKey, "+79776160622");
    assert.equal(clients[0]?.source, "Сайт «Жизнь самурая»");
    assert.equal(clients[0]?.status, "LEAD");
    assert.equal(clients[0]?.contactPreference, "PHONE");
    assert.match(clients[0]?.notes ?? "", /сайт-визитка/u);
    assert.match(clients[0]?.notes ?? "", /согласие на связь отмечено/u);
    assert.equal(clients[0]?.nextContactAction, "Ответить на заявку с сайта");
    assert.ok(clients[0]?.nextContactAt instanceof Date);
    assert.equal(interactions.length, 1);
    assert.equal(interactions[0]?.clientId, clients[0]?.id);
    assert.equal(interactions[0]?.serviceTitleSnapshot, null);
    assert.equal(interactions[0]?.preliminaryAmountKopecks, null);
    assert.equal(interactions[0]?.preliminaryWorkDays, null);
    assert.equal(interactions[0]?.brief.task, "Нужен сайт-визитка для моей студии.");
  });
});

test("public inquiry keeps a supported VK attribution on the new lead", async () => {
  const { database, clients } = createMemoryDatabase();

  await withServer(database, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeBody({ utmSource: "vk" })),
    });

    assert.equal(response.status, 202);
    assert.equal(clients.length, 1);
    assert.equal(clients[0]?.source, "Сайт «Жизнь самурая» · ВКонтакте");
  });
});

test("public inquiry validates phone, consent, and attribution before writing", async () => {
  const { database, clients } = createMemoryDatabase();

  await withServer(database, async (baseUrl) => {
    for (const body of [
      makeBody({ phone: "1234" }),
      makeBody({ phone: "+7 977 ABC-06-22" }),
      makeBody({ consent: false }),
      makeBody({ utmSource: "telegram" }),
    ]) {
      const response = await fetch(`${baseUrl}/api/public/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 400);
    }
    assert.equal(clients.length, 0);
  });
});

test("honeypot submissions receive a generic success without touching the database", async () => {
  const { database, clients } = createMemoryDatabase();

  await withServer(database, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeBody({ website: "https://spam.example" })),
    });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { submitted: true });
    assert.equal(clients.length, 0);
  });
});

test("repeat inquiries on a known phone are added to its history without exposing the match", async () => {
  const now = new Date("2026-12-27T10:00:00.000Z");
  const existingClient: StoredClient = {
    id: randomUUID(),
    name: "Существующий клиент",
    phone: "+7 977 616-06-22",
    phoneKey: "+79776160622",
    company: "",
    email: "",
    website: "",
    address: "",
    source: "Рекомендация",
    contactPreference: "PHONE",
    status: "ACTIVE",
    notes: "",
    nextContactAction: "",
    nextContactAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const { database, clients, interactions } = createMemoryDatabase([
    existingClient,
  ]);

  await withServer(database, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeBody({ utmSource: "max" })),
    });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { submitted: true });
    assert.equal(clients.length, 1);
    assert.equal(interactions.length, 1);
    assert.equal(interactions[0]?.clientId, existingClient.id);
    assert.equal(interactions[0]?.type, "MESSAGE");
    assert.equal(interactions[0]?.channel, "OTHER");
    assert.match(interactions[0]?.summary ?? "", /Нужен сайт-визитка/u);
    assert.match(interactions[0]?.summary ?? "", /Источник: MAX/u);
    assert.match(
      interactions[0]?.summary ?? "",
      /согласие на связь отмечено/iu,
    );
    assert.equal(
      existingClient.nextContactAction,
      "Ответить на новую заявку с сайта",
    );
    assert.ok(existingClient.nextContactAt instanceof Date);
  });
});

test("public inquiry limits repeated submissions from one address", async () => {
  const { database, clients } = createMemoryDatabase();

  await withServer(database, async (baseUrl) => {
    const responses: Response[] = [];
    for (let index = 0; index < 9; index += 1) {
      responses.push(
        await fetch(`${baseUrl}/api/public/leads`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": "198.51.100.10",
          },
          body: JSON.stringify(
            makeBody({ phone: `+7 900 000 00 ${String(10 + index)}` }),
          ),
        }),
      );
    }

    assert.equal(
      responses.filter((response) => response.status === 202).length,
      8,
    );
    assert.equal(responses[8]?.status, 429);
    assert.ok(responses[8]?.headers.get("retry-after"));
    assert.equal(clients.length, 8);

    const responseFromAnotherAddress = await fetch(
      `${baseUrl}/api/public/leads`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.11",
        },
        body: JSON.stringify(makeBody({ phone: "+7 900 000-00-99" })),
      },
    );
    assert.equal(responseFromAnotherAddress.status, 202);
    assert.equal(clients.length, 9);
  });
});
