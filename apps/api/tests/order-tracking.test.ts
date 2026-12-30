import express from "express";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createOrderTrackingAdminRouter,
  createPublicOrderTrackingRouter,
} from "../src/features/workspace/order-tracking.routes.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const startServer = async (database: DatabaseClient) => {
  const app = express();
  app.use(express.json());
  app.use("/api/workspace", createOrderTrackingAdminRouter({ database }));
  app.use(
    "/api/public/order-tracking",
    createPublicOrderTrackingRouter({ database }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};

test("admin creates expiring tracking links and stores only a token hash", async (context) => {
  const projectId = randomUUID();
  let saved: Record<string, unknown> | null = null;
  const database = {
    workspaceProject: {
      findUnique: async () => ({ id: projectId }),
    },
    workspaceOrderTrackingLink: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        saved = data;
        return { id: randomUUID() };
      },
    },
  } as unknown as DatabaseClient;
  const server = await startServer(database);
  context.after(server.close);

  const before = Date.now();
  const response = await fetch(
    `${server.baseUrl}/api/workspace/projects/${projectId}/order-tracking`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresInDays: 3 }),
    },
  );
  const payload = (await response.json()) as {
    token: string;
    expiresAt: string;
  };
  const after = Date.now();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(payload.token, /^[A-Za-z0-9_-]{43}$/u);
  assert.equal(
    saved?.tokenHash,
    createHash("sha256").update(payload.token).digest("hex"),
  );
  assert.notEqual(saved?.tokenHash, payload.token);
  assert.ok(Date.parse(payload.expiresAt) >= before + 3 * 24 * 60 * 60 * 1000);
  assert.ok(Date.parse(payload.expiresAt) <= after + 3 * 24 * 60 * 60 * 1000);
});

test("public tracking lookup returns only status metadata and rejects expired tokens", async (context) => {
  const token = "t".repeat(43);
  const expiresAt = new Date(Date.now() + 60_000);
  const updatedAt = new Date("2026-12-30T10:00:00.000Z");
  let lookup: Record<string, unknown> | null = null;
  let active = true;
  const database = {
    workspaceOrderTrackingLink: {
      findFirst: async ({
        where,
        select,
      }: {
        where: Record<string, unknown>;
        select: Record<string, unknown>;
      }) => {
        lookup = { where, select };
        return active
          ? {
              expiresAt,
              project: { status: "ACCEPTED", updatedAt },
            }
          : null;
      },
    },
  } as unknown as DatabaseClient;
  const server = await startServer(database);
  context.after(server.close);

  const response = await fetch(
    `${server.baseUrl}/api/public/order-tracking/lookup`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    },
  );
  const payload = (await response.json()) as Record<string, unknown>;

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.deepEqual(payload, {
    status: "ACCEPTED",
    updatedAt: updatedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
  assert.ok(lookup);
  const query = lookup as {
    where: {
      tokenHash: string;
      revokedAt: Date | null;
      expiresAt: { gt: Date };
    };
    select: Record<string, unknown>;
  };
  assert.equal(
    query.where.tokenHash,
    createHash("sha256").update(token).digest("hex"),
  );
  assert.equal(query.where.revokedAt, null);
  assert.ok(query.where.expiresAt.gt instanceof Date);
  assert.deepEqual(query.select, {
    expiresAt: true,
    project: { select: { status: true, updatedAt: true } },
  });

  active = false;
  const expired = await fetch(
    `${server.baseUrl}/api/public/order-tracking/lookup`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    },
  );
  assert.equal(expired.status, 410);
});
