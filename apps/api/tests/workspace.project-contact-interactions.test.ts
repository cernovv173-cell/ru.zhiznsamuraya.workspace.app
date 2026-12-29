import express from "express";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
} from "../src/features/auth/auth.security.js";
import { createProjectContactInteractionsRouter } from "../src/features/workspace/project-contact-interactions.routes.js";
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

type StoredInteraction = {
  id: string;
  projectId: string;
  projectContactId: string | null;
  contactName: string;
  phone: string;
  action: "CALL" | "MESSAGE";
  scheduledAt: Date;
  topic: string;
  status: "PLANNED" | "COMPLETED" | "CANCELLED";
  outcome: string;
  agreement: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const createFixture = () => {
  const projectId = randomUUID();
  const otherProjectId = randomUUID();
  const projectContactId = randomUUID();
  const otherProjectContactId = randomUUID();
  const project = {
    id: projectId,
    client: { name: "Анна Иванова", phone: "+7 900 123-45-67" },
  };
  const projectContact = {
    id: projectContactId,
    projectId,
    name: "Ирина Петрова",
    phone: "+7 900 222-33-44",
  };
  const interactions: StoredInteraction[] = [];
  const database = {
    workspaceProject: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === projectId ? project : null,
    },
    workspaceProjectContact: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; projectId: string };
      }) =>
        where.id === projectContactId && where.projectId === projectId
          ? projectContact
          : where.id === otherProjectContactId &&
              where.projectId === otherProjectId
            ? {
                ...projectContact,
                id: otherProjectContactId,
                projectId: otherProjectId,
              }
            : null,
    },
    workspaceProjectContactInteraction: {
      findMany: async ({ where }: { where: { projectId: string } }) =>
        interactions
          .filter((interaction) => interaction.projectId === where.projectId)
          .sort(
            (first, second) =>
              second.scheduledAt.getTime() - first.scheduledAt.getTime(),
          ),
      create: async ({
        data,
      }: {
        data: Omit<
          StoredInteraction,
          | "id"
          | "createdAt"
          | "updatedAt"
          | "status"
          | "outcome"
          | "agreement"
          | "completedAt"
        >;
      }) => {
        const now = new Date();
        const interaction: StoredInteraction = {
          id: randomUUID(),
          ...data,
          status: "PLANNED",
          outcome: "",
          agreement: "",
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        interactions.push(interaction);
        return interaction;
      },
      findFirst: async ({
        where,
      }: {
        where: { id: string; projectId: string };
      }) =>
        interactions.find(
          (interaction) =>
            interaction.id === where.id &&
            interaction.projectId === where.projectId,
        ) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; projectId: string; status: "PLANNED" };
        data: Partial<StoredInteraction>;
      }) => {
        const interaction = interactions.find(
          (record) =>
            record.id === where.id &&
            record.projectId === where.projectId &&
            record.status === where.status,
        );
        if (!interaction) return { count: 0 };
        Object.assign(interaction, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
  } as unknown as DatabaseClient;

  return {
    database,
    interactions,
    projectId,
    projectContactId,
    otherProjectContactId,
    otherProjectId,
  };
};

test("project contact follow-ups schedule, complete and retain communication history", async () => {
  const fixture = createFixture();
  const app = express();
  app.use(express.json());
  const privateRouter = express.Router();
  privateRouter.use(requireAdmin(config.auth));
  privateRouter.use(
    createProjectContactInteractionsRouter({ database: fixture.database }),
  );
  app.use("/api/workspace", privateRouter);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const collectionUrl = `${baseUrl}/api/workspace/projects/${fixture.projectId}/contact-interactions`;
    const headers = {
      Cookie: cookie,
      "Content-Type": "application/json",
    };

    const unauthorized = await fetch(collectionUrl);
    assert.equal(unauthorized.status, 401);

    const invalidTopic = await fetch(collectionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "CALL",
        scheduledAt: "2027-01-12T10:30:00.000Z",
        topic: "   ",
      }),
    });
    assert.equal(invalidTopic.status, 400);

    const scheduledAt = "2027-01-12T10:30:00.000Z";
    const mainClientResponse = await fetch(collectionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        contactId: null,
        action: "CALL",
        scheduledAt,
        topic: "Согласовать структуру сайта",
      }),
    });
    assert.equal(mainClientResponse.status, 201);
    const mainClientResult = (await mainClientResponse.json()) as {
      interaction: StoredInteraction;
    };
    assert.equal(mainClientResult.interaction.contactName, "Анна Иванова");
    assert.equal(mainClientResult.interaction.phone, "+7 900 123-45-67");
    assert.equal(mainClientResult.interaction.projectContactId, null);
    assert.equal(mainClientResult.interaction.status, "PLANNED");

    const otherProjectContact = await fetch(collectionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        contactId: fixture.otherProjectContactId,
        action: "MESSAGE",
        scheduledAt,
        topic: "Уточнить сроки",
      }),
    });
    assert.equal(otherProjectContact.status, 404);
    assert.equal(fixture.interactions.length, 1);

    const extraContactResponse = await fetch(collectionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        contactId: fixture.projectContactId,
        action: "MESSAGE",
        scheduledAt,
        topic: "Уточнить срок передачи материалов",
      }),
    });
    assert.equal(extraContactResponse.status, 201);
    const extraContactResult = (await extraContactResponse.json()) as {
      interaction: StoredInteraction;
    };
    assert.equal(extraContactResult.interaction.contactName, "Ирина Петрова");
    assert.equal(extraContactResult.interaction.phone, "+7 900 222-33-44");

    const cancelled = await fetch(
      `${collectionUrl}/${extraContactResult.interaction.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "CANCELLED" }),
      },
    );
    assert.equal(cancelled.status, 200);
    const cancelledResult = (await cancelled.json()) as {
      interaction: StoredInteraction;
    };
    assert.equal(cancelledResult.interaction.status, "CANCELLED");

    const completionUrl = `${collectionUrl}/${mainClientResult.interaction.id}`;
    const invalidCompletion = await fetch(completionUrl, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status: "COMPLETED", outcome: "  " }),
    });
    assert.equal(invalidCompletion.status, 400);

    const completed = await fetch(completionUrl, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        status: "COMPLETED",
        outcome: "Клиенту подходит второй вариант макета.",
        agreement: "Отправить обновлённую смету до пятницы.",
      }),
    });
    assert.equal(completed.status, 200);
    const completedResult = (await completed.json()) as {
      interaction: StoredInteraction;
    };
    assert.equal(completedResult.interaction.status, "COMPLETED");
    assert.equal(
      completedResult.interaction.outcome,
      "Клиенту подходит второй вариант макета.",
    );
    assert.equal(
      completedResult.interaction.agreement,
      "Отправить обновлённую смету до пятницы.",
    );
    assert.ok(completedResult.interaction.completedAt);

    const duplicateCompletion = await fetch(completionUrl, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        status: "COMPLETED",
        outcome: "Повторное завершение",
      }),
    });
    assert.equal(duplicateCompletion.status, 409);

    const list = await fetch(collectionUrl, { headers: { Cookie: cookie } });
    assert.equal(list.status, 200);
    const listResult = (await list.json()) as {
      interactions: StoredInteraction[];
    };
    assert.equal(listResult.interactions.length, 2);
    assert.equal(
      listResult.interactions.find(
        (interaction) => interaction.id === mainClientResult.interaction.id,
      )?.status,
      "COMPLETED",
    );
    assert.equal(
      listResult.interactions.find(
        (interaction) => interaction.id === extraContactResult.interaction.id,
      )?.status,
      "CANCELLED",
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
