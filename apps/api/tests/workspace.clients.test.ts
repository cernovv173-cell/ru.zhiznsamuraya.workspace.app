import assert from "node:assert/strict";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import pino from "pino";

import { createApp } from "../src/app.js";
import {
  createAdminCookie,
  createAdminSessionToken,
} from "../src/features/auth/auth.security.js";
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
  createdAt: Date;
  updatedAt: Date;
};

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const password = "workspace-client-test-password";
const salt = randomBytes(16);
const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: salt.toString("hex"),
  ADMIN_PASSWORD_HASH: scryptSync(password, salt, 64, SCRYPT_OPTIONS).toString(
    "hex",
  ),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

const createMemoryDatabase = () => {
  const clients: StoredClient[] = [];
  const publicClient = ({ phoneKey: _phoneKey, ...client }: StoredClient) =>
    client;
  const duplicateError = () =>
    Object.assign(new Error("Unique constraint"), { code: "P2002" });

  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      workspaceClient: {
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
          return publicClient(client);
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<Omit<StoredClient, "id" | "createdAt" | "updatedAt">>;
        }) => {
          const client = clients.find((record) => record.id === where.id);
          if (!client) {
            throw Object.assign(new Error("Record not found"), {
              code: "P2025",
            });
          }
          if (
            data.phoneKey &&
            clients.some(
              (record) =>
                record.id !== client.id && record.phoneKey === data.phoneKey,
            )
          ) {
            throw duplicateError();
          }
          Object.assign(client, data, { updatedAt: new Date() });
          return publicClient(client);
        },
      },
      workspaceProject: { findMany: async () => [] },
    },
  } as unknown as Database;

  return { database, clients };
};

test("client profile routes validate, persist, update and remain admin-only", async () => {
  const { database, clients } = createMemoryDatabase();
  const app = createApp({ config, database, logger: pino({ enabled: false }) });
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(config.auth.sessionSecret),
    false,
  ).split(";", 1)[0];

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const blockedUpdate = await fetch(
      `${baseUrl}/api/workspace/clients/${randomUUID()}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ACTIVE" }),
      },
    );
    assert.equal(blockedUpdate.status, 401);

    const invalidEmail = await fetch(`${baseUrl}/api/workspace/clients`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Анна",
        phone: "+7 900 000-00-00",
        email: "not-an-email",
      }),
    });
    assert.equal(invalidEmail.status, 400);
    assert.equal(clients.length, 0);

    const createdResponse = await fetch(`${baseUrl}/api/workspace/clients`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Анна Иванова",
        phone: "+7 900 000-00-00",
        company: "Студия Север",
        email: "anna@example.ru",
        source: "Рекомендация",
        contactPreference: "EMAIL",
        notes: "Сначала обсудить структуру сайта.",
      }),
    });
    assert.equal(createdResponse.status, 201);
    const created = (await createdResponse.json()) as {
      client: StoredClient;
    };
    assert.equal(created.client.status, "LEAD");
    assert.equal(created.client.contactPreference, "EMAIL");
    assert.equal(created.client.company, "Студия Север");
    assert.equal("phoneKey" in created.client, false);

    const duplicateResponse = await fetch(`${baseUrl}/api/workspace/clients`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "Дубликат", phone: "+7 (900) 000-00-00" }),
    });
    assert.equal(duplicateResponse.status, 409);

    const updatedResponse = await fetch(
      `${baseUrl}/api/workspace/clients/${created.client.id}`,
      {
        method: "PATCH",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: "+7 900 111-22-33",
          status: "ACTIVE",
          address: "Москва",
        }),
      },
    );
    assert.equal(updatedResponse.status, 200);
    const updated = (await updatedResponse.json()) as { client: StoredClient };
    assert.equal(updated.client.status, "ACTIVE");
    assert.equal(updated.client.phone, "+7 900 111-22-33");
    assert.equal(updated.client.address, "Москва");
    assert.equal(clients.length, 1);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
