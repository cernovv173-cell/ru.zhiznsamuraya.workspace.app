import express from "express";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
  requireWorkspaceRole,
} from "../src/features/auth/auth.security.js";
import { createProjectApprovalsShareRouter } from "../src/features/workspace/project-approvals-share.routes.js";
import { createProjectFilesRouter } from "../src/features/workspace/project-files.routes.js";
import { createProjectTemplatesRouter } from "../src/features/workspace/project-templates.routes.js";
import { createPublicApprovalRouter } from "../src/features/workspace/public-approval.routes.js";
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
const projectId = randomUUID();
const paymentId = randomUUID();
const approvalId = randomUUID();
const approvalProjectTitle = "Сайт компании";
const approvalRecord = {
  id: approvalId,
  projectId,
  title: "Макет главной страницы",
  details: "Проверьте первый экран и структуру страницы.",
  status: "WAITING",
  clientComment: "",
  respondedAt: null as Date | null,
  shareTokenHash: null as string | null,
  shareExpiresAt: null as Date | null,
  project: { title: approvalProjectTitle },
};

type FileRecord = {
  id: string;
  projectId: string;
  storageObjectId: string;
  fileName: string;
  contentType: string;
  sizeBytes: bigint;
  caption: string;
  contextType: string;
  contextId: string | null;
  contextTitle: string;
  clientVisible: boolean;
  createdAt: Date;
};

type TemplateRecord = {
  id: string;
  title: string;
  description: string;
  taskTitles: string[];
  checkTitles: string[];
  createdAt: Date;
  updatedAt: Date;
};

const createTestServer = () => {
  const files: FileRecord[] = [];
  const templates: TemplateRecord[] = [];
  const storageObjects = new Map<string, Uint8Array>();
  const templateUniqueError = () =>
    Object.assign(new Error("Duplicate title"), { code: "P2002" });
  const database = {
    workspaceProject: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === projectId
          ? { id: projectId, title: approvalProjectTitle }
          : null,
    },
    workspacePayment: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; projectId: string };
      }) =>
        where.id === paymentId && where.projectId === projectId
          ? { id: paymentId }
          : null,
    },
    workspaceProjectTask: {
      findFirst: async () => ({ title: "Подготовить страницу" }),
    },
    workspaceProjectMaterial: {
      findFirst: async () => ({ title: "Логотип" }),
    },
    workspaceProjectApproval: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        if (where.id === approvalId && where.projectId === projectId) {
          return { id: approvalRecord.id, status: approvalRecord.status };
        }
        const nowFilter = where.shareExpiresAt as { gt?: Date } | undefined;
        if (
          where.shareTokenHash === approvalRecord.shareTokenHash &&
          where.status === "WAITING" &&
          approvalRecord.shareExpiresAt &&
          nowFilter?.gt &&
          approvalRecord.shareExpiresAt > nowFilter.gt
        ) {
          return {
            id: approvalRecord.id,
            title: approvalRecord.title,
            details: approvalRecord.details,
            status: approvalRecord.status,
            shareExpiresAt: approvalRecord.shareExpiresAt,
            project: approvalRecord.project,
          };
        }
        return null;
      },
      update: async ({ data }: { data: Partial<typeof approvalRecord> }) => {
        Object.assign(approvalRecord, data);
        return { id: approvalRecord.id };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<typeof approvalRecord>;
      }) => {
        const expiry = where.shareExpiresAt as { gt?: Date } | undefined;
        const publicResponseMatches =
          where.shareTokenHash === approvalRecord.shareTokenHash &&
          where.status === "WAITING" &&
          Boolean(
            approvalRecord.shareExpiresAt &&
            expiry?.gt &&
            approvalRecord.shareExpiresAt > expiry.gt,
          );
        const adminRevokeMatches =
          where.id === approvalId && where.projectId === projectId;
        const adminShareMatches =
          where.id === approvalId &&
          where.projectId === projectId &&
          where.status === "WAITING" &&
          approvalRecord.status === "WAITING";
        if (!publicResponseMatches && !adminRevokeMatches && !adminShareMatches)
          return { count: 0 };
        Object.assign(approvalRecord, data);
        return { count: 1 };
      },
    },
    workspaceProjectFile: {
      findMany: async () =>
        files.map(({ storageObjectId: _storageObjectId, ...file }) => file),
      create: async ({
        data,
      }: {
        data: Omit<FileRecord, "id" | "createdAt">;
      }) => {
        const file = {
          ...data,
          clientVisible: false,
          id: randomUUID(),
          createdAt: new Date(),
        };
        files.push(file);
        const { storageObjectId: _storageObjectId, ...selectedFile } = file;
        return selectedFile;
      },
      findFirst: async ({
        where,
      }: {
        where: { id: string; projectId: string };
      }) =>
        files.find(
          (file) => file.id === where.id && file.projectId === where.projectId,
        ) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; projectId: string };
        data: { clientVisible: boolean };
      }) => {
        const file = files.find(
          (item) => item.id === where.id && item.projectId === where.projectId,
        );
        if (!file) return { count: 0 };
        Object.assign(file, data);
        return { count: 1 };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const index = files.findIndex((file) => file.id === where.id);
        if (index < 0) throw new Error("File not found");
        return files.splice(index, 1)[0];
      },
    },
    workspaceProjectTemplate: {
      findMany: async () => [...templates],
      create: async ({
        data,
      }: {
        data: Omit<TemplateRecord, "id" | "createdAt" | "updatedAt">;
      }) => {
        if (templates.some((template) => template.title === data.title))
          throw templateUniqueError();
        const now = new Date();
        const template = {
          ...data,
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        templates.push(template);
        return template;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<TemplateRecord>;
      }) => {
        const template = templates.find((item) => item.id === where.id);
        if (!template)
          throw Object.assign(new Error("Not found"), { code: "P2025" });
        if (
          data.title &&
          templates.some(
            (item) => item.id !== where.id && item.title === data.title,
          )
        )
          throw templateUniqueError();
        Object.assign(template, data, { updatedAt: new Date() });
        return template;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const index = templates.findIndex(
          (template) => template.id === where.id,
        );
        if (index < 0)
          throw Object.assign(new Error("Not found"), { code: "P2025" });
        return templates.splice(index, 1)[0];
      },
    },
  } as unknown as DatabaseClient;

  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (method === "POST") {
      const objectId = randomUUID();
      const body = init?.body as Uint8Array;
      storageObjects.set(objectId, Uint8Array.from(body));
      return new Response(JSON.stringify({ id: objectId }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    const objectId = url.split("/").at(-1) ?? "";
    if (method === "DELETE") {
      storageObjects.delete(objectId);
      return new Response(null, { status: 204 });
    }
    const stored = storageObjects.get(objectId);
    return stored
      ? new Response(stored, { status: 200 })
      : new Response(null, { status: 404 });
  };

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  const privateWorkspace = express.Router();
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(
    createProjectFilesRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "test-only-storage-token",
      },
      fetcher,
    }),
  );
  privateWorkspace.use(createProjectApprovalsShareRouter({ database }));
  privateWorkspace.use(createProjectTemplatesRouter({ database }));
  app.use("/api/workspace", privateWorkspace);
  app.use("/api/public/approvals", createPublicApprovalRouter({ database }));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    server,
    cookie,
    files,
    storageObjects,
    templates,
    approvalRecord,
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

test("finance role can upload payment PDFs but not unrelated project files", async () => {
  const app = express();
  app.use((_request, response, next) => {
    response.locals.adminSession = {
      userId: randomUUID(),
      username: "finance-user",
      role: "FINANCE",
    };
    next();
  });
  app.use(requireWorkspaceRole());
  app.post("/projects/:projectId/files", (_request, response) => {
    response.sendStatus(204);
  });
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects/${projectId}/files`;
    const paymentUpload = await fetch(url, {
      method: "POST",
      headers: { "X-Project-File-Context-Type": "PAYMENT" },
    });
    assert.equal(paymentUpload.status, 204);

    const unrelatedUpload = await fetch(url, {
      method: "POST",
      headers: { "X-Project-File-Context-Type": "PROJECT" },
    });
    assert.equal(unrelatedUpload.status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("project files stay private and round-trip through managed storage", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const filesUrl = `${baseUrl}/api/workspace/projects/${projectId}/files`;
    const blocked = await fetch(filesUrl);
    assert.equal(blocked.status, 401);

    const fileBytes = new TextEncoder().encode("samurai-logo-test");
    const uploaded = await fetch(filesUrl, {
      method: "POST",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/octet-stream",
        "X-Project-File-Name": encodeURIComponent("logo.png"),
        "X-Project-File-Content-Type": encodeURIComponent("image/png"),
        "X-Project-File-Caption": encodeURIComponent("Основной логотип"),
      },
      body: fileBytes,
    });
    assert.equal(uploaded.status, 201);
    const uploadedPayload = (await uploaded.json()) as {
      file: Record<string, unknown>;
    };
    assert.equal(uploadedPayload.file.fileName, "logo.png");
    assert.equal("storageObjectId" in uploadedPayload.file, false);
    assert.equal(fixture.files.length, 1);

    const listed = await fetch(filesUrl, {
      headers: { Cookie: fixture.cookie },
    });
    const listedPayload = (await listed.json()) as {
      files: Array<Record<string, unknown>>;
    };
    assert.equal(listedPayload.files.length, 1);
    assert.equal("storageObjectId" in (listedPayload.files[0] ?? {}), false);

    const fileId = String(uploadedPayload.file.id);
    assert.equal(uploadedPayload.file.clientVisible, false);
    const hiddenForClient = await fetch(`${filesUrl}/${fileId}/visibility`, {
      method: "PATCH",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ clientVisible: true }),
    });
    assert.equal(hiddenForClient.status, 200);
    assert.equal(fixture.files[0]?.clientVisible, true);
    const downloadUrl = `${filesUrl}/${fileId}/download`;
    assert.equal((await fetch(downloadUrl)).status, 401);
    const downloaded = await fetch(downloadUrl, {
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), fileBytes);

    const deleted = await fetch(`${filesUrl}/${fileId}`, {
      method: "DELETE",
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(deleted.status, 204);
    assert.equal(fixture.files.length, 0);
    assert.equal(fixture.storageObjects.size, 0);
  } finally {
    await fixture.close();
  }
});

test("payment attachments accept only scoped PDFs and can never be made client-visible", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const filesUrl = `${baseUrl}/api/workspace/projects/${projectId}/files`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/octet-stream",
      "X-Project-File-Name": encodeURIComponent("receipt.pdf"),
      "X-Project-File-Content-Type": encodeURIComponent("application/pdf"),
      "X-Project-File-Context-Type": "PAYMENT",
      "X-Project-File-Context-Id": paymentId,
    };
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\npayment-proof");
    const uploaded = await fetch(filesUrl, {
      method: "POST",
      headers,
      body: pdfBytes,
    });
    assert.equal(uploaded.status, 201);
    const payload = (await uploaded.json()) as {
      file: Record<string, unknown>;
    };
    assert.equal(payload.file.contextType, "PAYMENT");
    assert.equal(payload.file.contextId, paymentId);
    assert.equal(payload.file.clientVisible, false);

    const fileId = String(payload.file.id);
    const visibility = await fetch(`${filesUrl}/${fileId}/visibility`, {
      method: "PATCH",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ clientVisible: true }),
    });
    assert.equal(visibility.status, 403);
    assert.equal(fixture.files[0]?.clientVisible, false);

    const invalidPdf = await fetch(filesUrl, {
      method: "POST",
      headers: {
        ...headers,
        "X-Project-File-Name": encodeURIComponent("fake.pdf"),
      },
      body: new TextEncoder().encode("not a PDF"),
    });
    assert.equal(invalidPdf.status, 415);

    const unknownPayment = await fetch(filesUrl, {
      method: "POST",
      headers: {
        ...headers,
        "X-Project-File-Context-Id": randomUUID(),
      },
      body: pdfBytes,
    });
    assert.equal(unknownPayment.status, 404);
    assert.equal(fixture.files.length, 1);
  } finally {
    await fixture.close();
  }
});

test("templates can be managed and customer approval links are expiring, private and one-use", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const templateUrl = `${baseUrl}/api/workspace/templates`;
    const templateHeaders = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const createdTemplate = await fetch(templateUrl, {
      method: "POST",
      headers: templateHeaders,
      body: JSON.stringify({
        title: "Лендинг",
        description: "Одностраничный сайт",
        taskTitles: ["Подготовить тексты"],
        checkTitles: ["Проверить мобильную версию"],
      }),
    });
    assert.equal(createdTemplate.status, 201);
    const templatePayload = (await createdTemplate.json()) as {
      template: { id: string };
    };
    const templateId = templatePayload.template.id;
    const updatedTemplate = await fetch(`${templateUrl}/${templateId}`, {
      method: "PATCH",
      headers: templateHeaders,
      body: JSON.stringify({ description: "Обновлённое описание" }),
    });
    assert.equal(updatedTemplate.status, 200);
    assert.equal(fixture.templates[0]?.description, "Обновлённое описание");

    const shareUrl = `${baseUrl}/api/workspace/projects/${projectId}/approvals/${approvalId}/share`;
    const shared = await fetch(shareUrl, {
      method: "POST",
      headers: templateHeaders,
      body: JSON.stringify({ expiresInDays: 7 }),
    });
    assert.equal(shared.status, 201);
    const sharePayload = (await shared.json()) as {
      token: string;
      expiresAt: string;
    };
    assert.equal(
      fixture.approvalRecord.shareTokenHash,
      createHash("sha256").update(sharePayload.token).digest("hex"),
    );
    assert.notEqual(fixture.approvalRecord.shareTokenHash, sharePayload.token);

    const lookup = await fetch(`${baseUrl}/api/public/approvals/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: sharePayload.token }),
    });
    assert.equal(lookup.status, 200);
    assert.equal(lookup.headers.get("cache-control"), "no-store");
    const approvalPayload = (await lookup.json()) as {
      approval: Record<string, unknown>;
    };
    assert.equal(approvalPayload.approval.title, "Макет главной страницы");
    assert.equal(approvalPayload.approval.projectTitle, approvalProjectTitle);
    assert.equal("clientComment" in approvalPayload.approval, false);
    assert.equal("projectId" in approvalPayload.approval, false);

    const response = await fetch(`${baseUrl}/api/public/approvals/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: sharePayload.token,
        decision: "CHANGES_REQUESTED",
        comment: "Поправить заголовок",
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(fixture.approvalRecord.status, "CHANGES_REQUESTED");
    assert.equal(fixture.approvalRecord.clientComment, "Поправить заголовок");
    assert.equal(fixture.approvalRecord.shareTokenHash, null);

    const replay = await fetch(`${baseUrl}/api/public/approvals/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: sharePayload.token }),
    });
    assert.equal(replay.status, 410);

    const deletedTemplate = await fetch(`${templateUrl}/${templateId}`, {
      method: "DELETE",
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(deletedTemplate.status, 204);
    assert.equal(fixture.templates.length, 0);
  } finally {
    await fixture.close();
  }
});
