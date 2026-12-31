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
import {
  type EncryptedProjectRegistrarCredentials,
  decryptProjectRegistrarCredentials,
  encryptProjectRegistrarCredentials,
} from "../src/features/workspace/project-registrar-credentials.crypto.js";
import { readConfig } from "../src/lib/config.js";
import type { Database } from "../src/lib/database/database.js";

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const encryptionKey = randomBytes(32).toString("hex");
const salt = randomBytes(16);
const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: salt.toString("hex"),
  ADMIN_PASSWORD_HASH: scryptSync(
    "registrar-credentials-test-password",
    salt,
    64,
    SCRYPT_OPTIONS,
  ).toString("hex"),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  CREDENTIALS_ENCRYPTION_KEY: encryptionKey,
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

const createMemoryDatabase = () => {
  const projectId = randomUUID();
  const otherProjectId = randomUUID();
  const now = new Date("2026-12-01T10:00:00.000Z");
  const projects = new Map([
    [projectId, { id: projectId, title: "Сайт компании" }],
    [otherProjectId, { id: otherProjectId, title: "Второй сайт" }],
  ]);
  const records = new Map<
    string,
    EncryptedProjectRegistrarCredentials & {
      projectId: string;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  const nicRuRecords = new Map<
    string,
    EncryptedProjectRegistrarCredentials & {
      projectId: string;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      workspaceAuditEvent: { create: async () => ({}) },
      workspaceClient: { findMany: async () => [] },
      workspaceProject: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          projects.has(where.id) ? { id: where.id } : null,
        findMany: async () =>
          [...projects.values()].map((project) => ({
            ...project,
            client: { name: "Тестовый клиент" },
            totalKopecks: 100_000n,
            payments: [],
            expenses: [],
            contacts: [],
            workLogs: [],
            checks: [],
          })),
      },
      workspaceProjectRegistrarCredential: {
        findUnique: async ({ where }: { where: { projectId: string } }) =>
          records.get(where.projectId) ?? null,
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { projectId: string };
          create: EncryptedProjectRegistrarCredentials & {
            projectId: string;
          };
          update: EncryptedProjectRegistrarCredentials;
        }) => {
          const existing = records.get(where.projectId);
          const record = {
            ...(existing ?? {
              ...create,
              createdAt: now,
            }),
            ...update,
            projectId: where.projectId,
            updatedAt: new Date(),
          };
          records.set(where.projectId, record);
          return { updatedAt: record.updatedAt };
        },
      },
      workspaceProjectNicRuCredential: {
        findUnique: async ({ where }: { where: { projectId: string } }) =>
          nicRuRecords.get(where.projectId) ?? null,
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { projectId: string };
          create: EncryptedProjectRegistrarCredentials & {
            projectId: string;
          };
          update: EncryptedProjectRegistrarCredentials;
        }) => {
          const existing = nicRuRecords.get(where.projectId);
          const record = {
            ...(existing ?? {
              ...create,
              createdAt: now,
            }),
            ...update,
            projectId: where.projectId,
            updatedAt: new Date(),
          };
          nicRuRecords.set(where.projectId, record);
          return { updatedAt: record.updatedAt };
        },
      },
    },
  } as unknown as Database;

  return { database, projectId, otherProjectId, records, nicRuRecords };
};

test("REG.RU credentials use authenticated encryption bound to their project", () => {
  const credentials = {
    login: "example-project-login",
    password: "test-only-password-not-a-real-credential",
  };
  const encrypted = encryptProjectRegistrarCredentials(
    credentials,
    encryptionKey,
    "project-a",
  );
  const secondEncryption = encryptProjectRegistrarCredentials(
    credentials,
    encryptionKey,
    "project-a",
  );

  assert.notEqual(encrypted.iv, secondEncryption.iv);
  assert.deepEqual(
    decryptProjectRegistrarCredentials(encrypted, encryptionKey, "project-a"),
    credentials,
  );
  assert.throws(() =>
    decryptProjectRegistrarCredentials(encrypted, encryptionKey, "project-b"),
  );
  assert.throws(() =>
    decryptProjectRegistrarCredentials(
      {
        ...encrypted,
        encryptedPayload: `${encrypted.encryptedPayload[0] === "A" ? "B" : "A"}${encrypted.encryptedPayload.slice(1)}`,
      },
      encryptionKey,
      "project-a",
    ),
  );
});

test("REG.RU credential routes are admin-only, encrypted at rest, and omitted from the workspace list", async () => {
  const { database, projectId, otherProjectId, records } =
    createMemoryDatabase();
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
    const credentialsUrl = `${baseUrl}/api/workspace/projects/${projectId}/regru-credentials`;
    const jsonHeaders = {
      Cookie: cookie,
      "Content-Type": "application/json",
    };

    const blockedRead = await fetch(credentialsUrl);
    assert.equal(blockedRead.status, 401);
    const blockedWrite = await fetch(credentialsUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: "blocked", password: "blocked" }),
    });
    assert.equal(blockedWrite.status, 401);

    const missingProject = await fetch(
      `${baseUrl}/api/workspace/projects/${randomUUID()}/regru-credentials`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(missingProject.status, 404);

    const emptyRead = await fetch(credentialsUrl, {
      headers: { Cookie: cookie },
    });
    assert.equal(emptyRead.status, 200);
    assert.equal(emptyRead.headers.get("cache-control"), "no-store");
    assert.deepEqual(await emptyRead.json(), { credentials: null });

    const invalidWrite = await fetch(credentialsUrl, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ login: "example-project-login", password: "" }),
    });
    assert.equal(invalidWrite.status, 400);
    assert.equal(records.size, 0);

    const credentials = {
      login: "example-project-login",
      password: "test-only-password-not-a-real-credential",
    };
    const savedResponse = await fetch(credentialsUrl, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(credentials),
    });
    assert.equal(savedResponse.status, 200);
    assert.deepEqual(
      Object.keys(
        (await savedResponse.json()) as Record<string, unknown>,
      ).sort(),
      ["saved", "updatedAt"],
    );
    assert.equal(records.size, 1);
    const stored = records.get(projectId);
    assert.ok(stored);
    const storedText = JSON.stringify(stored);
    assert.equal(storedText.includes(credentials.login), false);
    assert.equal(storedText.includes(credentials.password), false);

    const restoredResponse = await fetch(credentialsUrl, {
      headers: { Cookie: cookie },
    });
    assert.equal(restoredResponse.status, 200);
    assert.deepEqual(await restoredResponse.json(), { credentials });

    const otherProjectResponse = await fetch(
      `${baseUrl}/api/workspace/projects/${otherProjectId}/regru-credentials`,
      { headers: { Cookie: cookie } },
    );
    assert.deepEqual(await otherProjectResponse.json(), {
      credentials: null,
    });

    const workspaceResponse = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(workspaceResponse.status, 200);
    const workspaceText = await workspaceResponse.text();
    assert.equal(workspaceText.includes(credentials.login), false);
    assert.equal(workspaceText.includes(credentials.password), false);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("NIC.RU credentials are admin-only, encrypted separately, and preserve REG.RU access", async () => {
  const { database, projectId, records, nicRuRecords } = createMemoryDatabase();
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
    const nicRuUrl = `${baseUrl}/api/workspace/projects/${projectId}/nicru-credentials`;
    const regRuUrl = `${baseUrl}/api/workspace/projects/${projectId}/regru-credentials`;
    const jsonHeaders = {
      Cookie: cookie,
      "Content-Type": "application/json",
    };

    const blockedRead = await fetch(nicRuUrl);
    assert.equal(blockedRead.status, 401);

    const regRuCredentials = {
      login: "existing-regru-login",
      password: "existing-regru-test-password",
    };
    const regRuSaved = await fetch(regRuUrl, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(regRuCredentials),
    });
    assert.equal(regRuSaved.status, 200);

    const nicRuCredentials = {
      login: "nicru-test-login",
      password: "nicru-test-password-not-real",
    };
    const nicRuSaved = await fetch(nicRuUrl, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(nicRuCredentials),
    });
    assert.equal(nicRuSaved.status, 200);
    assert.equal(records.size, 1);
    assert.equal(nicRuRecords.size, 1);

    const storedNicRu = nicRuRecords.get(projectId);
    assert.ok(storedNicRu);
    const storedNicRuText = JSON.stringify(storedNicRu);
    assert.equal(storedNicRuText.includes(nicRuCredentials.login), false);
    assert.equal(storedNicRuText.includes(nicRuCredentials.password), false);

    const nicRuRestored = await fetch(nicRuUrl, {
      headers: { Cookie: cookie },
    });
    assert.equal(nicRuRestored.status, 200);
    assert.deepEqual(await nicRuRestored.json(), {
      credentials: nicRuCredentials,
    });

    const regRuPreserved = await fetch(regRuUrl, {
      headers: { Cookie: cookie },
    });
    assert.equal(regRuPreserved.status, 200);
    assert.deepEqual(await regRuPreserved.json(), {
      credentials: regRuCredentials,
    });

    const workspaceResponse = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(workspaceResponse.status, 200);
    const workspaceText = await workspaceResponse.text();
    assert.equal(workspaceText.includes(nicRuCredentials.login), false);
    assert.equal(workspaceText.includes(nicRuCredentials.password), false);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("REG.RU credential routes fail closed when the encryption key is missing", async () => {
  const { database, projectId } = createMemoryDatabase();
  const configWithoutKey = readConfig({
    ADMIN_USERNAME: "operator",
    ADMIN_PASSWORD_SALT: salt.toString("hex"),
    ADMIN_PASSWORD_HASH: scryptSync(
      "registrar-credentials-test-password",
      salt,
      64,
      SCRYPT_OPTIONS,
    ).toString("hex"),
    SESSION_SECRET: randomBytes(48).toString("base64url"),
    NODE_ENV: "test",
    WEB_ORIGINS: "http://127.0.0.1:5173",
  });
  const app = createApp({
    config: configWithoutKey,
    database,
    logger: pino({ enabled: false }),
  });
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(configWithoutKey.auth.sessionSecret),
    false,
  ).split(";", 1)[0];

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/workspace/projects/${projectId}/regru-credentials`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(response.status, 503);

    const nicRuResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/workspace/projects/${projectId}/nicru-credentials`,
      { headers: { Cookie: cookie } },
    );
    assert.equal(nicRuResponse.status, 503);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
