import express from "express";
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
import { createWorkspaceRecordDeletionRouter } from "../src/features/workspace/record-deletion.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { Database, DatabaseClient } from "../src/lib/database/database.js";

const SCRYPT_OPTIONS = {
  N: 32_768,
  r: 8,
  p: 1,
  maxmem: 128 * 1024 * 1024,
} as const;
const password = "workspace-record-delete-test-password";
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

const createDatabase = ({
  projectCount = 0,
  projectTitle = "Новый сайт",
  files = [],
}: {
  projectCount?: number;
  projectTitle?: string;
  files?: { storageObjectId: string }[];
} = {}) => {
  const calls: string[] = [];
  const clientId = randomUUID();
  const projectId = randomUUID();
  const clientRecord = { id: clientId, name: "Анна Иванова" };
  const projectRecord = { id: projectId, title: projectTitle, files };
  const tx = {
    workspaceClient: {
      findUnique: async () => clientRecord,
      delete: async () => {
        calls.push("client.delete");
        return clientRecord;
      },
    },
    workspaceClientInteraction: {
      deleteMany: async () => {
        calls.push("clientInteraction.deleteMany");
        return { count: 1 };
      },
    },
    workspaceProject: {
      count: async () => projectCount,
      findUnique: async () => projectRecord,
      delete: async () => {
        calls.push("project.delete");
        return projectRecord;
      },
    },
    workspaceProjectPortalShare: {
      deleteMany: async () => calls.push("portal"),
    },
    workspaceProjectPaymentStage: {
      deleteMany: async () => calls.push("paymentStages"),
    },
    workspaceProjectRegistrarCredential: {
      deleteMany: async () => calls.push("registrarCredentials"),
    },
    workspaceProjectNicRuCredential: {
      deleteMany: async () => calls.push("nicRuCredentials"),
    },
    workspaceProjectApproval: {
      deleteMany: async () => calls.push("approvals"),
    },
    workspaceProjectFile: { deleteMany: async () => calls.push("files") },
    workspaceProjectMaterial: {
      deleteMany: async () => calls.push("materials"),
    },
    workspaceProjectChangeRequest: {
      deleteMany: async () => calls.push("changeRequests"),
    },
    workspaceProjectRenewal: { deleteMany: async () => calls.push("renewals") },
    workspaceProjectEstimateItem: {
      deleteMany: async () => calls.push("estimateItems"),
    },
    workspaceProjectTask: { deleteMany: async () => calls.push("tasks") },
    workspaceProjectCheck: { deleteMany: async () => calls.push("checks") },
    workspaceProjectContactInteraction: {
      deleteMany: async () => calls.push("contactInteractions"),
    },
    workspaceProjectContact: { deleteMany: async () => calls.push("contacts") },
    workspaceProjectWorkLog: { deleteMany: async () => calls.push("workLogs") },
    workspaceExpense: { deleteMany: async () => calls.push("expenses") },
    workspacePayment: { deleteMany: async () => calls.push("payments") },
  };
  const client = {
    ...tx,
    workspaceAuditEvent: { create: async () => ({}) },
    $transaction: async (
      callback: (transaction: unknown) => Promise<unknown>,
    ) => callback(tx),
  } as unknown as DatabaseClient;
  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client,
  } as Database;

  return { database, calls, clientId, projectId };
};

const withServer = async (
  database: Database,
  run: (baseUrl: string, cookie: string) => Promise<void>,
) => {
  const app = createApp({ config, database, logger: pino({ enabled: false }) });
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(config.auth.sessionSecret),
    false,
  ).split(";", 1)[0]!;

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}`, cookie);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
};

const withDeletionRouter = async (
  database: DatabaseClient,
  fetcher: typeof fetch,
  run: (baseUrl: string) => Promise<void>,
) => {
  const app = express();
  app.use(express.json());
  app.use(
    "/api/workspace",
    createWorkspaceRecordDeletionRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "storage-test-token",
      },
      fetcher,
    }),
  );
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
};

const jsonHeaders = (cookie?: string) => ({
  "Content-Type": "application/json",
  ...(cookie ? { Cookie: cookie } : {}),
});

test("client deletion is admin-only and blocked while projects remain", async () => {
  const { database, calls, clientId } = createDatabase({ projectCount: 2 });
  await withServer(database, async (baseUrl, cookie) => {
    const unauthenticated = await fetch(
      `${baseUrl}/api/workspace/clients/${clientId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(),
        body: JSON.stringify({ confirmName: "Анна Иванова" }),
      },
    );
    assert.equal(unauthenticated.status, 401);

    const blocked = await fetch(
      `${baseUrl}/api/workspace/clients/${clientId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Анна Иванова" }),
      },
    );
    assert.equal(blocked.status, 409);
    assert.deepEqual(calls, []);
  });
});

test("client deletion requires exact name and removes contact history", async () => {
  const { database, calls, clientId } = createDatabase();
  await withServer(database, async (baseUrl, cookie) => {
    const mismatch = await fetch(
      `${baseUrl}/api/workspace/clients/${clientId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Анна" }),
      },
    );
    assert.equal(mismatch.status, 400);
    assert.deepEqual(calls, []);

    const deleted = await fetch(
      `${baseUrl}/api/workspace/clients/${clientId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Анна Иванова" }),
      },
    );
    assert.equal(deleted.status, 204);
    assert.deepEqual(calls, ["clientInteraction.deleteMany", "client.delete"]);
  });
});

test("project deletion removes related records in a transaction", async () => {
  const { database, calls, projectId } = createDatabase();
  await withServer(database, async (baseUrl, cookie) => {
    const mismatch = await fetch(
      `${baseUrl}/api/workspace/projects/${projectId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Неправильное название" }),
      },
    );
    assert.equal(mismatch.status, 400);
    assert.deepEqual(calls, []);

    const deleted = await fetch(
      `${baseUrl}/api/workspace/projects/${projectId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Новый сайт" }),
      },
    );
    assert.equal(deleted.status, 200);
    assert.deepEqual(await deleted.json(), {
      deleted: true,
      storageCleanupFailed: 0,
    });
    assert.deepEqual(calls, [
      "portal",
      "paymentStages",
      "registrarCredentials",
      "nicRuCredentials",
      "approvals",
      "files",
      "materials",
      "changeRequests",
      "renewals",
      "estimateItems",
      "tasks",
      "checks",
      "contactInteractions",
      "contacts",
      "workLogs",
      "expenses",
      "payments",
      "project.delete",
    ]);
  });
});

test("project deletion is refused if storage credentials are missing for attached objects", async () => {
  const { database, calls, projectId } = createDatabase({
    files: [{ storageObjectId: randomUUID() }],
  });
  await withServer(database, async (baseUrl, cookie) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/projects/${projectId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ confirmName: "Новый сайт" }),
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(calls, []);
  });
});

test("project deletion reports storage objects that failed cleanup", async () => {
  const objectId = randomUUID();
  const { database, calls, projectId } = createDatabase({
    files: [{ storageObjectId: objectId }],
  });
  let requestedUrl = "";
  let authorization = "";
  const fetcher: typeof fetch = async (input, init) => {
    requestedUrl = String(input);
    authorization = new Headers(init?.headers).get("Authorization") ?? "";
    return new Response(null, { status: 503 });
  };

  await withDeletionRouter(database.client, fetcher, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/api/workspace/projects/${projectId}`,
      {
        method: "DELETE",
        headers: jsonHeaders(),
        body: JSON.stringify({ confirmName: "Новый сайт" }),
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      deleted: true,
      storageCleanupFailed: 1,
    });
  });

  assert.equal(
    requestedUrl,
    `https://storage.example.test/objects/${objectId}`,
  );
  assert.equal(authorization, "Bearer storage-test-token");
  assert.ok(calls.includes("project.delete"));
});
