import express from "express";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import { requireWorkspaceRole } from "../src/features/auth/auth.security.js";
import { createPublicReviewsRouter } from "../src/features/workspace/public-reviews.routes.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { HttpError } from "../src/lib/http/http-error.js";

const startServer = async (database: DatabaseClient) => {
  const app = express();
  app.use(express.json());
  app.use("/api/public/reviews", createPublicReviewsRouter({ database }));
  app.use(
    (
      error: unknown,
      _request: express.Request,
      response: express.Response,
      _next: (error?: unknown) => void,
    ) => {
      const status = error instanceof HttpError ? error.status : 500;
      response.status(status).json({
        message: error instanceof Error ? error.message : "Unexpected error",
      });
    },
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}/api/public/reviews`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};

test("public review submission stays pending and published feed is consent-filtered", async (context) => {
  const created: Array<Record<string, unknown>> = [];
  let publicQuery: unknown;
  const visibleItem = {
    id: "d9190cee-3f10-4da0-a51d-9b287d91de4c",
    displayName: "Алексей",
    reviewText: "Всё получилось аккуратно и по срокам.",
    publishedAt: "2026-12-29T10:00:00.000Z",
  };
  const database = {
    workspacePublicReview: {
      create: async (args: Record<string, unknown>) => {
        created.push(args);
        return { id: "c1956503-ce4d-4ba8-bb4c-56d1a189a7c1" };
      },
      findMany: async (args: unknown) => {
        publicQuery = args;
        return [visibleItem];
      },
    },
  } as unknown as DatabaseClient;
  const server = await startServer(database);
  context.after(server.close);

  const submitted = await fetch(server.baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Алексей",
      reviewText: "Всё получилось аккуратно и по срокам.",
      publicationConsent: true,
      website: "",
    }),
  });
  assert.equal(submitted.status, 202);
  assert.deepEqual(await submitted.json(), { submitted: true });
  assert.equal(created.length, 1);
  const createArgs = created[0] as {
    data: Record<string, unknown>;
  };
  assert.equal(createArgs.data.publicationConsent, true);
  assert.ok(createArgs.data.publicationConsentAt instanceof Date);
  assert.equal("status" in createArgs.data, false);

  const publicResponse = await fetch(server.baseUrl);
  assert.equal(publicResponse.status, 200);
  assert.deepEqual(await publicResponse.json(), { items: [visibleItem] });
  assert.deepEqual(publicQuery, {
    where: { status: "PUBLISHED", publicationConsent: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      displayName: true,
      reviewText: true,
      publishedAt: true,
    },
  });
});

test("API rejects review submissions without explicit publication consent", async (context) => {
  let createCalls = 0;
  const database = {
    workspacePublicReview: {
      create: async () => {
        createCalls += 1;
        return { id: "c1956503-ce4d-4ba8-bb4c-56d1a189a7c1" };
      },
      findMany: async () => [],
    },
  } as unknown as DatabaseClient;
  const server = await startServer(database);
  context.after(server.close);

  const response = await fetch(server.baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Алексей",
      reviewText: "Всё получилось аккуратно и по срокам.",
      publicationConsent: false,
      website: "",
    }),
  });
  assert.equal(response.status, 400);
  assert.equal(createCalls, 0);
});

test("review moderation is restricted to the owner role", () => {
  const checkRole = (role: "OWNER" | "EDITOR" | "FINANCE" | "VIEWER") => {
    let nextError: unknown;
    const request = {
      path: "/public-reviews",
      method: "GET",
    } as express.Request;
    const response = {
      locals: {
        adminSession: { userId: "user-id", username: "reviewer", role },
      },
    } as unknown as express.Response;
    requireWorkspaceRole()(request, response, (error) => {
      nextError = error;
    });
    return nextError;
  };

  assert.equal(checkRole("OWNER"), undefined);
  const forbidden = checkRole("EDITOR");
  assert.ok(forbidden instanceof HttpError);
  assert.equal(forbidden.status, 403);
});

test("honeypot review submissions are acknowledged without storing them", async (context) => {
  let createCalls = 0;
  const database = {
    workspacePublicReview: {
      create: async () => {
        createCalls += 1;
        return { id: "c1956503-ce4d-4ba8-bb4c-56d1a189a7c1" };
      },
      findMany: async () => [],
    },
  } as unknown as DatabaseClient;
  const server = await startServer(database);
  context.after(server.close);

  const response = await fetch(server.baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Spam",
      reviewText: "Это проверочная запись для ловушки.",
      publicationConsent: true,
      website: "https://example.invalid",
    }),
  });
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { submitted: true });
  assert.equal(createCalls, 0);
});
