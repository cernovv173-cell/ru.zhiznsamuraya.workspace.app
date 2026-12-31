import express from "express";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
} from "../src/features/auth/auth.security.js";
import { createProjectPlanningRouter } from "../src/features/workspace/project-planning.routes.js";
import {
  createProjectPortalAdminRouter,
  createPublicProjectPortalRouter,
} from "../src/features/workspace/project-portal.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const sessionSecret = randomBytes(48).toString("base64url");
const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: "a".repeat(32),
  ADMIN_PASSWORD_HASH: "b".repeat(128),
  SESSION_SECRET: sessionSecret,
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

const createFixture = () => {
  const projectId = randomUUID();
  const files = [
    {
      id: randomUUID(),
      projectId,
      storageObjectId: randomUUID(),
      fileName: "для-заказчика.pdf",
      contentType: "application/pdf",
      sizeBytes: 6n,
      caption: "Внутренняя подпись не должна попасть клиенту",
      clientVisible: true,
      createdAt: new Date("2026-12-20T12:00:00.000Z"),
    },
    {
      id: randomUUID(),
      projectId,
      storageObjectId: randomUUID(),
      fileName: "internal-notes.pdf",
      contentType: "application/pdf",
      sizeBytes: 6n,
      caption: "Секретные заметки",
      clientVisible: false,
      createdAt: new Date("2026-12-21T12:00:00.000Z"),
    },
  ];
  const project = {
    id: projectId,
    title: "Сайт компании",
    status: "ACCEPTED",
    deadlineAt: new Date("2027-02-01T12:00:00.000Z"),
    nextAction: "Сверить главную страницу",
    nextActionAt: new Date("2027-01-05T12:00:00.000Z"),
    totalKopecks: 0n,
    notes: "Секретная внутренняя заметка",
  };
  const stages: Array<Record<string, any>> = [];
  const payments: Array<Record<string, any>> = [];
  const estimateItems: Array<Record<string, any>> = [];
  const shares: Array<Record<string, any>> = [];

  const database = {
    appSetting: { findUnique: async () => null },
    workspaceProject: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === projectId ? { id: projectId } : null,
    },
    workspaceProjectPaymentStage: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date();
        const stage = {
          id: randomUUID(),
          ...data,
          paymentId: null,
          payment: null,
          createdAt: now,
          updatedAt: now,
        };
        stages.push(stage);
        return stage;
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const stage = stages.find(
          (item) => item.id === where.id && item.projectId === where.projectId,
        );
        if (!stage) return null;
        const payment = payments.find((item) => item.id === stage.paymentId);
        return {
          ...stage,
          payment: payment ? { id: payment.id, paidAt: payment.paidAt } : null,
        };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const stage = stages.find((item) => item.id === where.id);
        if (!stage) throw new Error("Payment stage not found");
        Object.assign(stage, data, { updatedAt: new Date() });
        return stage;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; projectId: string; paymentId: null };
        data: { paymentId: string };
      }) => {
        const stage = stages.find(
          (item) =>
            item.id === where.id &&
            item.projectId === where.projectId &&
            item.paymentId === null,
        );
        if (!stage) return { count: 0 };
        Object.assign(stage, data, { updatedAt: new Date() });
        return { count: 1 };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const index = stages.findIndex((item) => item.id === where.id);
        if (index < 0) throw new Error("Payment stage not found");
        return stages.splice(index, 1)[0];
      },
    },
    workspacePayment: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const payment = { id: randomUUID(), ...data };
        payments.push(payment);
        return { id: payment.id };
      },
    },
    workspaceProjectEstimateItem: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date();
        const item = {
          id: randomUUID(),
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        estimateItems.push(item);
        return item;
      },
      findFirst: async ({
        where,
      }: { where?: { id?: string; projectId?: string } } = {}) => {
        if (where?.id) {
          return (
            estimateItems.find(
              (item) =>
                item.id === where.id && item.projectId === where.projectId,
            ) ?? null
          );
        }
        return estimateItems.at(-1) ?? null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const item = estimateItems.find((record) => record.id === where.id);
        if (!item) throw new Error("Estimate row not found");
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      },
      deleteMany: async ({
        where,
      }: {
        where: { id: string; projectId: string };
      }) => {
        const index = estimateItems.findIndex(
          (item) => item.id === where.id && item.projectId === where.projectId,
        );
        if (index < 0) return { count: 0 };
        estimateItems.splice(index, 1);
        return { count: 1 };
      },
    },
    workspaceProjectPortalShare: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { projectId: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const existing = shares.find(
          (share) => share.projectId === where.projectId,
        );
        if (existing) Object.assign(existing, update);
        else shares.push({ id: randomUUID(), revokedAt: null, ...create });
        return existing ?? shares.at(-1);
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { projectId: string; tokenHash: { not: null }; revokedAt: null };
        data: Record<string, unknown>;
      }) => {
        const share = shares.find(
          (item) =>
            item.projectId === where.projectId &&
            item.tokenHash !== null &&
            item.revokedAt === null,
        );
        if (!share) return { count: 0 };
        Object.assign(share, data);
        return { count: 1 };
      },
      findFirst: async ({
        where,
      }: {
        where: { tokenHash: string; expiresAt: { gt: Date } };
      }) => {
        const share = shares.find(
          (item) =>
            item.tokenHash === where.tokenHash &&
            item.revokedAt === null &&
            item.expiresAt > where.expiresAt.gt,
        );
        if (!share) return null;
        return {
          project: {
            ...project,
            payments: [],
            paymentStages: [],
            stages: [],
            estimateItems: estimateItems.map(
              ({ id, title, amountKopecks }) => ({
                id,
                title,
                amountKopecks,
              }),
            ),
            approvals: [],
            materials: [],
            changeRequests: [],
            files: files
              .filter(
                (file) =>
                  file.projectId === share.projectId && file.clientVisible,
              )
              .map(({ id, fileName, contentType, sizeBytes, createdAt }) => ({
                id,
                fileName,
                contentType,
                sizeBytes,
                createdAt,
              })),
          },
          expiresAt: share.expiresAt,
          projectId: share.projectId,
        };
      },
    },
    workspaceProjectFile: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        files.find(
          (file) =>
            file.id === where.id &&
            file.projectId === where.projectId &&
            (where.clientVisible !== true || file.clientVisible),
        ) ?? null,
    },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) =>
      callback(database),
  } as unknown as DatabaseClient;

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  const privateRouter = express.Router();
  privateRouter.use(requireAdmin(config.auth));
  privateRouter.use(createProjectPlanningRouter({ database }));
  privateRouter.use(createProjectPortalAdminRouter({ database }));
  app.use("/api/workspace", privateRouter);
  app.use(
    "/api/public/portals",
    createPublicProjectPortalRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "test-only-storage-token",
      },
      fetcher: async () =>
        new Response(new TextEncoder().encode("pdf123"), {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        }),
    }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    app,
    cookie,
    projectId,
    project,
    stages,
    payments,
    estimateItems,
    shares,
    files,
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

test("planned payment stages create a single real payment only when received", async () => {
  const fixture = createFixture();
  try {
    const baseUrl = await fixture.baseUrl();
    const url = `${baseUrl}/api/workspace/projects/${fixture.projectId}/payment-stages`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Аванс",
            amountKopecks: "10000",
            dueAt: "2027-01-10T12:00:00.000Z",
          }),
        })
      ).status,
      401,
    );

    const invalid = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Аванс",
        amountKopecks: "0",
        dueAt: "2027-01-10T12:00:00.000Z",
      }),
    });
    assert.equal(invalid.status, 400);

    const created = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Аванс",
        amountKopecks: "12500",
        dueAt: "2027-01-10T12:00:00.000Z",
      }),
    });
    assert.equal(created.status, 201);
    const { paymentStage } = (await created.json()) as {
      paymentStage: {
        id: string;
        amountKopecks: string;
        paymentId: string | null;
      };
    };
    assert.equal(paymentStage.amountKopecks, "12500");
    assert.equal(paymentStage.paymentId, null);
    assert.equal(fixture.payments.length, 0);

    const received = await fetch(`${url}/${paymentStage.id}/receive`, {
      method: "POST",
      headers,
      body: JSON.stringify({ paidAt: "2027-01-10T12:00:00.000Z" }),
    });
    assert.equal(received.status, 200);
    const receivedPayload = (await received.json()) as {
      paymentStage: { paymentId: string; payment: { id: string } };
    };
    assert.equal(
      receivedPayload.paymentStage.paymentId,
      fixture.payments[0]?.id,
    );
    assert.equal(
      receivedPayload.paymentStage.payment.id,
      fixture.payments[0]?.id,
    );
    assert.equal(fixture.payments.length, 1);

    const duplicate = await fetch(`${url}/${paymentStage.id}/receive`, {
      method: "POST",
      headers,
      body: JSON.stringify({ paidAt: "2027-01-10T12:00:00.000Z" }),
    });
    assert.equal(duplicate.status, 409);
    assert.equal(fixture.payments.length, 1);
  } finally {
    await fixture.close();
  }
});

test("estimate rows persist privately and portal links reveal only approved project details", async () => {
  const fixture = createFixture();
  try {
    const baseUrl = await fixture.baseUrl();
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const estimateUrl = `${baseUrl}/api/workspace/projects/${fixture.projectId}/estimate-items`;
    const createdItem = await fetch(estimateUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Разработка страницы",
        amountKopecks: "85000",
      }),
    });
    assert.equal(createdItem.status, 201);
    const itemPayload = (await createdItem.json()) as {
      estimateItem: { amountKopecks: string };
    };
    assert.equal(itemPayload.estimateItem.amountKopecks, "85000");
    assert.equal(fixture.estimateItems.length, 1);

    const portalUrl = `${baseUrl}/api/workspace/projects/${fixture.projectId}/portal`;
    const createdPortal = await fetch(portalUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ expiresInDays: 7 }),
    });
    assert.equal(createdPortal.status, 201);
    assert.equal(createdPortal.headers.get("cache-control"), "no-store");
    const portalPayload = (await createdPortal.json()) as {
      token: string;
      expiresAt: string;
    };
    assert.equal(fixture.shares.length, 1);
    assert.equal(
      fixture.shares[0]?.tokenHash,
      createHash("sha256").update(portalPayload.token).digest("hex"),
    );
    assert.notEqual(fixture.shares[0]?.tokenHash, portalPayload.token);

    const lookup = await fetch(`${baseUrl}/api/public/portals/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: portalPayload.token }),
    });
    assert.equal(lookup.status, 200);
    assert.equal(lookup.headers.get("cache-control"), "no-store");
    assert.equal(lookup.headers.get("referrer-policy"), "no-referrer");
    const publicPayload = (await lookup.json()) as {
      project: Record<string, unknown>;
      expiresAt: string;
    };
    assert.equal(publicPayload.project.title, "Сайт компании");
    assert.equal(publicPayload.project.nextAction, "Сверить главную страницу");
    assert.deepEqual(Object.keys(publicPayload.project).sort(), [
      "approvals",
      "balanceKopecks",
      "changeRequests",
      "deadlineAt",
      "estimateItems",
      "files",
      "materials",
      "nextAction",
      "nextActionAt",
      "paidKopecks",
      "paymentStages",
      "payments",
      "stages",
      "status",
      "title",
      "totalKopecks",
    ]);
    assert.deepEqual(publicPayload.project.estimateItems, [
      {
        id: fixture.estimateItems[0]?.id,
        title: "Разработка страницы",
        amountKopecks: "85000",
      },
    ]);
    const publicFiles = publicPayload.project.files as Array<
      Record<string, unknown>
    >;
    assert.equal(publicFiles.length, 1);
    assert.equal(publicFiles[0]?.fileName, "для-заказчика.pdf");
    assert.equal("caption" in (publicFiles[0] ?? {}), false);
    assert.equal("storageObjectId" in (publicFiles[0] ?? {}), false);

    const hiddenDownload = await fetch(
      `${baseUrl}/api/public/portals/download`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: portalPayload.token,
          fileId: fixture.files[1]?.id,
        }),
      },
    );
    assert.equal(hiddenDownload.status, 404);

    const visibleDownload = await fetch(
      `${baseUrl}/api/public/portals/download`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: portalPayload.token,
          fileId: fixture.files[0]?.id,
        }),
      },
    );
    assert.equal(visibleDownload.status, 200);
    assert.equal(visibleDownload.headers.get("cache-control"), "no-store");
    assert.equal(
      visibleDownload.headers.get("x-content-type-options"),
      "nosniff",
    );
    assert.equal(await visibleDownload.text(), "pdf123");

    const revoked = await fetch(portalUrl, { method: "DELETE", headers });
    assert.equal(revoked.status, 204);
    const invalidAfterRevoke = await fetch(
      `${baseUrl}/api/public/portals/lookup`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: portalPayload.token }),
      },
    );
    assert.equal(invalidAfterRevoke.status, 410);
  } finally {
    await fixture.close();
  }
});
