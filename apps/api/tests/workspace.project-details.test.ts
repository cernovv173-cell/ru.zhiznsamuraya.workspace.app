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
const password = "workspace-project-details-test-password";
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

type StoredWorkLog = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  durationMinutes: number;
  createdAt: Date;
  updatedAt: Date;
};

type StoredCheck = {
  id: string;
  projectId: string;
  title: string;
  completed: boolean;
  position: number;
  isCustom: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const defaultCheckTitles = [
  "Сверить страницы и материалы с задачей проекта",
  "Проверить ссылки, кнопки и навигацию",
  "Протестировать формы и отправку заявок (если есть)",
  "Проверить отображение на телефоне и планшете",
  "Проверить отображение в основных браузерах",
  "Проверить тексты, изображения и контактные данные",
  "Заполнить заголовки, описание и favicon",
  "Проверить домен, HTTPS и перенаправления (если подключены)",
  "Провести финальную проверку с заказчиком",
] as const;

const createMemoryDatabase = () => {
  const clientId = randomUUID();
  const projectId = randomUUID();
  const now = new Date("2026-12-01T10:00:00.000Z");
  const project = {
    id: projectId,
    clientId,
    title: "Сайт компании",
    totalKopecks: 250_000n,
    status: "ACCEPTED" as const,
    createdAt: now,
    updatedAt: now,
    deadlineAt: null as Date | null,
    nextAction: "Согласовать структуру",
    nextActionAt: null as Date | null,
    notes: "",
    client: { name: "Анна Иванова" },
    payments: [] as Array<{ amountKopecks: bigint }>,
    expenses: [] as Array<{ amountKopecks: bigint }>,
    contacts: [] as unknown[],
  };
  const projects = [project];
  const workLogs: StoredWorkLog[] = [];
  const templateId = randomUUID();
  const template = {
    id: templateId,
    taskTitles: ["Подготовить тексты", "Согласовать первый экран"],
    checkTitles: ["Проверить тексты", "Проверить мобильную версию"],
    stageTitles: [],
  };
  const checks: StoredCheck[] = defaultCheckTitles.map((title, position) => ({
    id: randomUUID(),
    projectId,
    title,
    completed: false,
    position,
    isCustom: false,
    createdAt: now,
    updatedAt: now,
  }));

  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      workspaceAuditEvent: { create: async () => ({}) },
      workspaceClient: {
        findMany: async () => [],
        findUnique: async ({ where }: { where: { id: string } }) =>
          where.id === clientId ? { id: clientId } : null,
      },
      workspaceProjectTemplate: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          where.id === templateId ? template : null,
      },
      workspaceProject: {
        findMany: async () =>
          projects.map((record) => ({
            ...record,
            payments: [...record.payments],
            expenses: [...record.expenses],
            contacts: [...record.contacts],
            workLogs: workLogs
              .filter((entry) => entry.projectId === record.id)
              .sort(
                (left, right) =>
                  right.createdAt.getTime() - left.createdAt.getTime(),
              ),
            checks: checks
              .filter((check) => check.projectId === record.id)
              .sort((left, right) => left.position - right.position),
          })),
        findUnique: async ({ where }: { where: { id: string } }) => {
          const record = projects.find((item) => item.id === where.id);
          return record ? { id: record.id } : null;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<typeof project>;
        }) => {
          const record = projects.find((item) => item.id === where.id);
          if (!record)
            throw Object.assign(new Error("Not found"), { code: "P2025" });
          Object.assign(record, data, { updatedAt: new Date() });
          return {
            id: record.id,
            title: record.title,
            status: record.status,
            nextAction: record.nextAction,
            nextActionAt: record.nextActionAt,
            deadlineAt: record.deadlineAt,
            notes: record.notes,
            updatedAt: record.updatedAt,
          };
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const nestedChecks = data.checks as {
            create: Array<{ title: string; position: number }>;
          };
          const createdAt = new Date();
          const createdProject = {
            id: randomUUID(),
            clientId: data.clientId as string,
            title: data.title as string,
            totalKopecks: data.totalKopecks as bigint,
            status: "ACCEPTED" as const,
            createdAt,
            updatedAt: createdAt,
            deadlineAt: data.deadlineAt as Date | null,
            nextAction: data.nextAction as string,
            nextActionAt: data.nextActionAt as Date | null,
            notes: data.notes as string,
            client: { name: "Анна Иванова" },
            payments: [],
            expenses: [],
            contacts: [],
          };
          projects.push(createdProject);
          const projectChecks = nestedChecks.create.map((check) => ({
            id: randomUUID(),
            projectId: createdProject.id,
            title: check.title,
            completed: false,
            position: check.position,
            isCustom: false,
            createdAt,
            updatedAt: createdAt,
          }));
          checks.push(...projectChecks);
          const nestedTasks = data.tasks as
            { create: Array<{ title: string }> } | undefined;
          const projectTasks = (nestedTasks?.create ?? []).map((task) => ({
            id: randomUUID(),
            projectId: createdProject.id,
            title: task.title,
          }));
          return {
            ...createdProject,
            checks: projectChecks,
            tasks: projectTasks,
            workLogs: [],
          };
        },
      },
      workspaceProjectWorkLog: {
        create: async ({
          data,
        }: {
          data: Pick<
            StoredWorkLog,
            "projectId" | "title" | "description" | "durationMinutes"
          >;
        }) => {
          const createdAt = new Date();
          const record = {
            id: randomUUID(),
            ...data,
            createdAt,
            updatedAt: createdAt,
          };
          workLogs.push(record);
          return record;
        },
        findFirst: async ({
          where,
        }: {
          where: { id: string; projectId: string };
        }) =>
          workLogs.find(
            (entry) =>
              entry.id === where.id && entry.projectId === where.projectId,
          ) ?? null,
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<
            Pick<StoredWorkLog, "title" | "description" | "durationMinutes">
          >;
        }) => {
          const entry = workLogs.find((item) => item.id === where.id);
          if (!entry) throw new Error("Record not found");
          Object.assign(entry, data, { updatedAt: new Date() });
          return entry;
        },
        deleteMany: async ({
          where,
        }: {
          where: { id: string; projectId: string };
        }) => {
          const index = workLogs.findIndex(
            (entry) =>
              entry.id === where.id && entry.projectId === where.projectId,
          );
          if (index === -1) return { count: 0 };
          workLogs.splice(index, 1);
          return { count: 1 };
        },
      },
      workspaceProjectCheck: {
        findFirst: async ({
          where,
          orderBy,
        }: {
          where: { id?: string; projectId: string };
          orderBy?: { position: "desc" };
        }) => {
          const matching = checks.filter(
            (check) =>
              check.projectId === where.projectId &&
              (where.id === undefined || check.id === where.id),
          );
          if (where.id) return matching[0] ?? null;
          if (orderBy?.position === "desc") {
            return (
              [...matching].sort(
                (left, right) => right.position - left.position,
              )[0] ?? null
            );
          }
          return matching[0] ?? null;
        },
        create: async ({
          data,
        }: {
          data: Omit<
            StoredCheck,
            "id" | "createdAt" | "updatedAt" | "completed"
          >;
        }) => {
          const createdAt = new Date();
          const record = {
            id: randomUUID(),
            ...data,
            completed: false,
            createdAt,
            updatedAt: createdAt,
          };
          checks.push(record);
          return record;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { completed: boolean };
        }) => {
          const record = checks.find((item) => item.id === where.id);
          if (!record) throw new Error("Record not found");
          Object.assign(record, data, { updatedAt: new Date() });
          return record;
        },
        deleteMany: async ({
          where,
        }: {
          where: { id: string; projectId: string; isCustom: true };
        }) => {
          const index = checks.findIndex(
            (check) =>
              check.id === where.id &&
              check.projectId === where.projectId &&
              check.isCustom === where.isCustom,
          );
          if (index === -1) return { count: 0 };
          checks.splice(index, 1);
          return { count: 1 };
        },
      },
    },
  } as unknown as Database;

  return {
    database,
    projectId,
    clientId,
    workLogs,
    checks,
    templateId,
    template,
  };
};

test("project details, work history and readiness checks stay private and project-scoped", async () => {
  const {
    database,
    projectId,
    clientId,
    workLogs,
    checks,
    templateId,
    template,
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
    const jsonHeaders = { Cookie: cookie, "Content-Type": "application/json" };
    const projectUrl = `${baseUrl}/api/workspace/projects/${projectId}`;

    const blocked = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(blocked.status, 401);

    const workspaceResponse = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(workspaceResponse.status, 200);
    const workspace = (await workspaceResponse.json()) as {
      projects: Array<{
        id: string;
        checks: StoredCheck[];
        workLogs: StoredWorkLog[];
      }>;
    };
    assert.equal(
      workspace.projects[0]?.checks.length,
      defaultCheckTitles.length,
    );
    assert.equal(workspace.projects[0]?.workLogs.length, 0);

    const updatedProjectResponse = await fetch(projectUrl, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Новый сайт компании",
        notes: "Согласовать визуальную концепцию",
      }),
    });
    assert.equal(updatedProjectResponse.status, 200);
    const updatedProject = (await updatedProjectResponse.json()) as {
      project: { title: string; notes: string };
    };
    assert.equal(updatedProject.project.title, "Новый сайт компании");
    assert.equal(
      updatedProject.project.notes,
      "Согласовать визуальную концепцию",
    );

    const invalidWorkLog = await fetch(`${projectUrl}/work-logs`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ title: "Сделано", description: "  " }),
    });
    assert.equal(invalidWorkLog.status, 400);
    assert.equal(workLogs.length, 0);

    const createdLogResponse = await fetch(`${projectUrl}/work-logs`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        title: "Подготовлен макет",
        description:
          "Сверстан первый экран и согласована структура главной страницы.",
        durationMinutes: 90,
      }),
    });
    assert.equal(createdLogResponse.status, 201);
    const createdLog = (await createdLogResponse.json()) as {
      workLog: StoredWorkLog;
    };
    assert.equal(createdLog.workLog.projectId, projectId);
    assert.equal(createdLog.workLog.durationMinutes, 90);
    assert.equal(workLogs.length, 1);

    const wrongProjectUpdate = await fetch(
      `${baseUrl}/api/workspace/projects/${randomUUID()}/work-logs/${createdLog.workLog.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ title: "Чужой проект" }),
      },
    );
    assert.equal(wrongProjectUpdate.status, 404);

    const updatedLogResponse = await fetch(
      `${projectUrl}/work-logs/${createdLog.workLog.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({
          title: "Главная страница готова",
          description: "Макет утверждён заказчиком.",
          durationMinutes: 45,
        }),
      },
    );
    assert.equal(updatedLogResponse.status, 200);
    const updatedLog = (await updatedLogResponse.json()) as {
      workLog: StoredWorkLog;
    };
    assert.equal(updatedLog.workLog.title, "Главная страница готова");
    assert.equal(updatedLog.workLog.durationMinutes, 45);

    const addedCheckResponse = await fetch(`${projectUrl}/checks`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ title: "Проверить аналитику посещений" }),
    });
    assert.equal(addedCheckResponse.status, 201);
    const addedCheck = (await addedCheckResponse.json()) as {
      check: StoredCheck;
    };
    assert.equal(addedCheck.check.isCustom, true);
    assert.equal(addedCheck.check.completed, false);

    const completedCheckResponse = await fetch(
      `${projectUrl}/checks/${addedCheck.check.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ completed: true }),
      },
    );
    assert.equal(completedCheckResponse.status, 200);
    const completedCheck = (await completedCheckResponse.json()) as {
      check: StoredCheck;
    };
    assert.equal(completedCheck.check.completed, true);

    const defaultCheckId = checks.find((check) => !check.isCustom)?.id;
    assert.ok(defaultCheckId);
    const protectedDelete = await fetch(
      `${projectUrl}/checks/${defaultCheckId}`,
      {
        method: "DELETE",
        headers: { Cookie: cookie },
      },
    );
    assert.equal(protectedDelete.status, 400);

    const deletedCustomCheck = await fetch(
      `${projectUrl}/checks/${addedCheck.check.id}`,
      {
        method: "DELETE",
        headers: { Cookie: cookie },
      },
    );
    assert.equal(deletedCustomCheck.status, 204);

    const createdProjectResponse = await fetch(
      `${baseUrl}/api/workspace/projects`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          clientId,
          title: "Новый проект",
          totalKopecks: "150000",
          deadlineAt: null,
          nextAction: "Собрать материалы",
          nextActionAt: null,
          notes: "",
        }),
      },
    );
    assert.equal(createdProjectResponse.status, 201);
    const createdProject = (await createdProjectResponse.json()) as {
      project: {
        checks: StoredCheck[];
        workLogs: StoredWorkLog[];
        tasks: Array<{ title: string }>;
      };
    };
    assert.equal(
      createdProject.project.checks.length,
      defaultCheckTitles.length,
    );
    assert.ok(createdProject.project.checks.every((check) => !check.isCustom));
    assert.deepEqual(createdProject.project.workLogs, []);
    assert.deepEqual(createdProject.project.tasks, []);

    const templateProjectResponse = await fetch(
      `${baseUrl}/api/workspace/projects`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          clientId,
          templateId,
          title: "Лендинг по шаблону",
          totalKopecks: "150000",
          deadlineAt: null,
          nextAction: "Получить тексты",
          nextActionAt: null,
          notes: "",
        }),
      },
    );
    assert.equal(templateProjectResponse.status, 201);
    const templateProject = (await templateProjectResponse.json()) as {
      project: {
        checks: StoredCheck[];
        tasks: Array<{ title: string }>;
      };
    };
    assert.deepEqual(
      templateProject.project.checks.map((check) => check.title),
      template.checkTitles,
    );
    assert.deepEqual(
      templateProject.project.tasks.map((task) => task.title),
      template.taskTitles,
    );

    const deletedLog = await fetch(
      `${projectUrl}/work-logs/${createdLog.workLog.id}`,
      {
        method: "DELETE",
        headers: { Cookie: cookie },
      },
    );
    assert.equal(deletedLog.status, 204);
    assert.equal(workLogs.length, 0);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
