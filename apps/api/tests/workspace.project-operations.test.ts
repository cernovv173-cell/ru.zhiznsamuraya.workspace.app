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
    "project-operations-test-password",
    salt,
    64,
    SCRYPT_OPTIONS,
  ).toString("hex"),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

type StoredRecord = Record<string, unknown> & {
  id: string;
  projectId: string;
  createdAt: Date;
  updatedAt: Date;
};

const createStore = (records: StoredRecord[]) => ({
  create: async ({ data }: { data: Record<string, unknown> }) => {
    const now = new Date();
    const record = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
    } as StoredRecord;
    records.push(record);
    return record;
  },
  findFirst: async ({ where }: { where: { id: string; projectId: string } }) =>
    records.find(
      (record) =>
        record.id === where.id && record.projectId === where.projectId,
    ) ?? null,
  update: async ({
    where,
    data,
  }: {
    where: { id: string };
    data: Record<string, unknown>;
  }) => {
    const record = records.find((item) => item.id === where.id);
    if (!record) throw new Error("Record not found");
    Object.assign(record, data, { updatedAt: new Date() });
    return record;
  },
  deleteMany: async ({
    where,
  }: {
    where: { id: string; projectId: string };
  }) => {
    const index = records.findIndex(
      (record) =>
        record.id === where.id && record.projectId === where.projectId,
    );
    if (index < 0) return { count: 0 };
    records.splice(index, 1);
    return { count: 1 };
  },
});

const createMemoryDatabase = () => {
  const projectId = randomUUID();
  const otherProjectId = randomUUID();
  const projects = [projectId, otherProjectId].map((id) => ({
    id,
    clientId: randomUUID(),
    title: "Сайт компании",
    totalKopecks: 250_000n,
    status: "ACCEPTED" as const,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
    deadlineAt: null,
    nextAction: "Согласовать структуру",
    nextActionAt: null,
    notes: "",
    client: { name: "Анна Иванова" },
    payments: [],
    expenses: [],
    contacts: [],
    workLogs: [],
    checks: [],
  }));
  const tasks: StoredRecord[] = [];
  const approvals: StoredRecord[] = [];
  const materials: StoredRecord[] = [];
  const changeRequests: StoredRecord[] = [];
  const renewals: StoredRecord[] = [];
  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      workspaceAuditEvent: { create: async () => ({}) },
      workspaceClient: { findMany: async () => [] },
      workspaceProject: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          projects.find((project) => project.id === where.id) ?? null,
        findMany: async () =>
          projects.map((project) => ({
            ...project,
            tasks: tasks.filter((record) => record.projectId === project.id),
            approvals: approvals.filter(
              (record) => record.projectId === project.id,
            ),
            materials: materials.filter(
              (record) => record.projectId === project.id,
            ),
            changeRequests: changeRequests.filter(
              (record) => record.projectId === project.id,
            ),
            renewals: renewals.filter(
              (record) => record.projectId === project.id,
            ),
          })),
      },
      workspaceProjectTask: createStore(tasks),
      workspaceProjectApproval: createStore(approvals),
      workspaceProjectMaterial: createStore(materials),
      workspaceProjectChangeRequest: createStore(changeRequests),
      workspaceProjectRenewal: createStore(renewals),
    },
  } as unknown as Database;

  return {
    database,
    projectId,
    otherProjectId,
    tasks,
    approvals,
    materials,
    changeRequests,
    renewals,
  };
};

test("project tasks, approvals, materials, change requests and renewals persist privately", async () => {
  const {
    database,
    projectId,
    otherProjectId,
    tasks,
    approvals,
    materials,
    changeRequests,
    renewals,
  } = createMemoryDatabase();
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
    const projectUrl = `${baseUrl}/api/workspace/projects/${projectId}`;
    const jsonHeaders = {
      Cookie: cookie,
      "Content-Type": "application/json",
    };

    const blocked = await fetch(`${projectUrl}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Задача" }),
    });
    assert.equal(blocked.status, 401);

    const invalidTask = await fetch(`${projectUrl}/tasks`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ title: "   " }),
    });
    assert.equal(invalidTask.status, 400);

    const taskResponse = await fetch(`${projectUrl}/tasks`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Подготовить главную страницу",
        description: "Собрать первый экран и форму заявки",
        dueAt: "2027-01-15T12:00:00.000Z",
        priority: "HIGH",
      }),
    });
    assert.equal(taskResponse.status, 201);
    const task = (await taskResponse.json()) as {
      task: {
        id: string;
        status: string;
        priority: string;
        completedAt: Date | null;
      };
    };
    assert.equal(task.task.status, "TODO");
    assert.equal(task.task.priority, "HIGH");
    assert.equal(task.task.completedAt, null);

    const taskUpdated = await fetch(
      `${baseUrl}/api/workspace/projects/${otherProjectId}/tasks/${task.task.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ status: "DONE" }),
      },
    );
    assert.equal(taskUpdated.status, 404);
    const taskCompleted = await fetch(`${projectUrl}/tasks/${task.task.id}`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ status: "DONE" }),
    });
    assert.equal(taskCompleted.status, 200);
    assert.ok(tasks[0]?.completedAt instanceof Date);

    const approvalResponse = await fetch(`${projectUrl}/approvals`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Согласование дизайна",
        details: "Отправлен макет главной страницы",
        status: "WAITING",
      }),
    });
    assert.equal(approvalResponse.status, 201);
    const approval = (await approvalResponse.json()) as {
      approval: { id: string; status: string; sentAt: Date | null };
    };
    assert.equal(approval.approval.status, "WAITING");
    assert.ok(approval.approval.sentAt);
    approvals[0]!.shareTokenHash = "test-token-hash";
    approvals[0]!.shareExpiresAt = new Date(Date.now() + 60_000);
    const approvalUpdated = await fetch(
      `${projectUrl}/approvals/${approval.approval.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({
          status: "CHANGES_REQUESTED",
          clientComment: "Поменять цвет кнопки",
        }),
      },
    );
    assert.equal(approvalUpdated.status, 200);
    assert.ok(approvals[0]?.respondedAt instanceof Date);
    assert.equal(approvals[0]?.shareTokenHash, null);
    assert.equal(approvals[0]?.shareExpiresAt, null);

    const approvalReopened = await fetch(
      `${projectUrl}/approvals/${approval.approval.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ status: "WAITING" }),
      },
    );
    assert.equal(approvalReopened.status, 200);
    approvals[0]!.shareTokenHash = "content-change-token-hash";
    approvals[0]!.shareExpiresAt = new Date(Date.now() + 60_000);
    const approvalContentEdited = await fetch(
      `${projectUrl}/approvals/${approval.approval.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ details: "Обновлённая версия макета" }),
      },
    );
    assert.equal(approvalContentEdited.status, 200);
    assert.equal(approvals[0]?.shareTokenHash, null);
    assert.equal(approvals[0]?.shareExpiresAt, null);

    const materialResponse = await fetch(`${projectUrl}/materials`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Тексты для страниц",
        details: "Главная и раздел услуг",
        dueAt: "2027-01-12T12:00:00.000Z",
      }),
    });
    assert.equal(materialResponse.status, 201);
    const material = (await materialResponse.json()) as {
      material: { id: string; status: string };
    };
    assert.equal(material.material.status, "WAITING");
    const materialReceived = await fetch(
      `${projectUrl}/materials/${material.material.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ status: "RECEIVED" }),
      },
    );
    assert.equal(materialReceived.status, 200);
    assert.ok(materials[0]?.receivedAt instanceof Date);

    const changeResponse = await fetch(`${projectUrl}/change-requests`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Добавить каталог услуг",
        description: "Новый раздел с карточками услуг",
        extraCostKopecks: "250000",
        extraDays: 4,
      }),
    });
    assert.equal(changeResponse.status, 201);
    const change = (await changeResponse.json()) as {
      changeRequest: { id: string; extraCostKopecks: string | null };
    };
    assert.equal(change.changeRequest.extraCostKopecks, "250000");
    assert.equal(changeRequests[0]?.extraCostKopecks, 250_000n);
    const changeUpdated = await fetch(
      `${projectUrl}/change-requests/${change.changeRequest.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ status: "AGREED" }),
      },
    );
    assert.equal(changeUpdated.status, 200);
    const updatedChange = (await changeUpdated.json()) as {
      changeRequest: { extraCostKopecks: string | null };
    };
    assert.equal(updatedChange.changeRequest.extraCostKopecks, "250000");

    const renewalResponse = await fetch(`${projectUrl}/renewals`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        type: "DOMAIN",
        title: "Продление домена example.ru",
        provider: "REG.RU",
        renewalAt: "2027-02-01T12:00:00.000Z",
        amountKopecks: "125000",
      }),
    });
    assert.equal(renewalResponse.status, 201);
    const renewal = (await renewalResponse.json()) as {
      renewal: { id: string; amountKopecks: string | null };
    };
    assert.equal(renewal.renewal.amountKopecks, "125000");
    const renewalUpdated = await fetch(
      `${projectUrl}/renewals/${renewal.renewal.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ provider: "REG.RU · личный кабинет" }),
      },
    );
    assert.equal(renewalUpdated.status, 200);
    const updatedRenewal = (await renewalUpdated.json()) as {
      renewal: { amountKopecks: string | null };
    };
    assert.equal(updatedRenewal.renewal.amountKopecks, "125000");
    const renewalDeleted = await fetch(
      `${projectUrl}/renewals/${renewal.renewal.id}`,
      { method: "DELETE", headers: { Cookie: cookie } },
    );
    assert.equal(renewalDeleted.status, 204);
    assert.equal(renewals.length, 0);

    const workspaceResponse = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(workspaceResponse.status, 200);
    const workspace = (await workspaceResponse.json()) as {
      projects: Array<{
        id: string;
        tasks: Array<{ id: string; status: string }>;
        approvals: Array<{ id: string }>;
        materials: Array<{ id: string }>;
        changeRequests: Array<{ id: string; extraCostKopecks: string | null }>;
        renewals: Array<{ id: string }>;
      }>;
    };
    const savedProject = workspace.projects.find(
      (item) => item.id === projectId,
    );
    assert.ok(savedProject);
    assert.equal(savedProject.tasks.length, 1);
    assert.equal(savedProject.tasks[0]?.status, "DONE");
    assert.equal(savedProject.approvals.length, 1);
    assert.equal(savedProject.materials.length, 1);
    assert.equal(savedProject.changeRequests[0]?.extraCostKopecks, "250000");
    assert.deepEqual(savedProject.renewals, []);

    const taskDeleted = await fetch(`${projectUrl}/tasks/${task.task.id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    assert.equal(taskDeleted.status, 204);
    assert.equal(tasks.length, 0);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
