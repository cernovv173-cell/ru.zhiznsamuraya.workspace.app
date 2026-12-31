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
const password = "workspace-project-contact-test-password";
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

type StoredProjectContact = {
  id: string;
  projectId: string;
  name: string;
  phone: string;
  question: string;
  createdAt: Date;
  updatedAt: Date;
};

const createMemoryDatabase = () => {
  const projectId = randomUUID();
  const contacts: StoredProjectContact[] = [];
  const project = {
    id: projectId,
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
    portalShare: {
      expiresAt: new Date("2027-01-15T12:00:00.000Z"),
      revokedAt: null,
    },
    client: { name: "Анна Иванова" },
    payments: [],
    expenses: [],
  };

  const database = {
    check: async () => undefined,
    close: async () => undefined,
    client: {
      workspaceClient: { findMany: async () => [] },
      workspaceAuditEvent: { create: async () => ({}) },
      workspaceProject: {
        findMany: async () => [
          {
            ...project,
            contacts: [...contacts].sort(
              (left, right) =>
                left.createdAt.getTime() - right.createdAt.getTime(),
            ),
          },
        ],
        findUnique: async ({ where }: { where: { id: string } }) =>
          where.id === project.id ? { id: project.id } : null,
      },
      workspaceProjectContact: {
        create: async ({
          data,
        }: {
          data: Pick<
            StoredProjectContact,
            "projectId" | "name" | "phone" | "question"
          >;
        }) => {
          const now = new Date();
          const contact = {
            id: randomUUID(),
            ...data,
            createdAt: now,
            updatedAt: now,
          };
          contacts.push(contact);
          return contact;
        },
        findFirst: async ({
          where,
        }: {
          where: { id: string; projectId: string };
        }) =>
          contacts.find(
            (contact) =>
              contact.id === where.id && contact.projectId === where.projectId,
          ) ?? null,
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<
            Pick<StoredProjectContact, "name" | "phone" | "question">
          >;
        }) => {
          const contact = contacts.find((record) => record.id === where.id);
          if (!contact) throw new Error("Record not found");
          Object.assign(contact, data, { updatedAt: new Date() });
          return contact;
        },
        deleteMany: async ({
          where,
        }: {
          where: { id: string; projectId: string };
        }) => {
          const index = contacts.findIndex(
            (contact) =>
              contact.id === where.id && contact.projectId === where.projectId,
          );
          if (index === -1) return { count: 0 };
          contacts.splice(index, 1);
          return { count: 1 };
        },
      },
    },
  } as unknown as Database;

  return { database, projectId, contacts };
};

test("project contact routes persist multiple contacts and remain admin-only", async () => {
  const { database, projectId, contacts } = createMemoryDatabase();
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
    const collectionUrl = `${baseUrl}/api/workspace/projects/${projectId}/contacts`;

    const blocked = await fetch(collectionUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ирина", phone: "+7 900 000-00-00" }),
    });
    assert.equal(blocked.status, 401);

    const invalidPhone = await fetch(collectionUrl, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ирина", phone: "12" }),
    });
    assert.equal(invalidPhone.status, 400);
    assert.equal(contacts.length, 0);

    const invalidName = await fetch(collectionUrl, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "   ", phone: "+7 900 111-22-33" }),
    });
    assert.equal(invalidName.status, 400);

    const missingProject = await fetch(
      `${baseUrl}/api/workspace/projects/${randomUUID()}/contacts`,
      {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Ирина", phone: "+7 900 111-22-33" }),
      },
    );
    assert.equal(missingProject.status, 404);

    const createdResponse = await fetch(collectionUrl, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Ирина Петрова",
        phone: "+7 900 111-22-33",
        question: "Уточнить сроки согласования макета",
      }),
    });
    assert.equal(createdResponse.status, 201);
    const created = (await createdResponse.json()) as {
      contact: StoredProjectContact;
    };
    assert.equal(created.contact.projectId, projectId);
    assert.equal(created.contact.name, "Ирина Петрова");
    assert.equal(
      created.contact.question,
      "Уточнить сроки согласования макета",
    );

    const secondResponse = await fetch(collectionUrl, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Олег Сидоров",
        phone: "+7 900 222-33-44",
      }),
    });
    assert.equal(secondResponse.status, 201);
    assert.equal(contacts.length, 2);

    const workspaceResponse = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Cookie: cookie },
    });
    assert.equal(workspaceResponse.status, 200);
    const workspace = (await workspaceResponse.json()) as {
      projects: Array<{
        id: string;
        contacts: StoredProjectContact[];
        portalHasActiveShare: boolean;
        portalShareExpiresAt: string;
        portalShare?: unknown;
      }>;
    };
    assert.equal(workspace.projects[0]?.id, projectId);
    assert.equal(workspace.projects[0]?.contacts.length, 2);
    assert.equal(workspace.projects[0]?.portalHasActiveShare, true);
    assert.equal(
      workspace.projects[0]?.portalShareExpiresAt,
      "2027-01-15T12:00:00.000Z",
    );
    assert.equal("portalShare" in (workspace.projects[0] ?? {}), false);

    const emptyPatch = await fetch(`${collectionUrl}/${created.contact.id}`, {
      method: "PATCH",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);

    const invalidPatch = await fetch(`${collectionUrl}/${created.contact.id}`, {
      method: "PATCH",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "1" }),
    });
    assert.equal(invalidPatch.status, 400);

    const wrongProjectPatch = await fetch(
      `${baseUrl}/api/workspace/projects/${randomUUID()}/contacts/${created.contact.id}`,
      {
        method: "PATCH",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ question: "Новое уточнение" }),
      },
    );
    assert.equal(wrongProjectPatch.status, 404);

    const updatedResponse = await fetch(
      `${collectionUrl}/${created.contact.id}`,
      {
        method: "PATCH",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Ирина Петрова",
          question: "Спросить, когда будет готов текст",
        }),
      },
    );
    assert.equal(updatedResponse.status, 200);
    const updated = (await updatedResponse.json()) as {
      contact: StoredProjectContact;
    };
    assert.equal(updated.contact.question, "Спросить, когда будет готов текст");
    assert.equal(updated.contact.phone, "+7 900 111-22-33");

    const wrongProjectDelete = await fetch(
      `${baseUrl}/api/workspace/projects/${randomUUID()}/contacts/${created.contact.id}`,
      { method: "DELETE", headers: { Cookie: cookie } },
    );
    assert.equal(wrongProjectDelete.status, 404);
    assert.equal(contacts.length, 2);

    const deleted = await fetch(`${collectionUrl}/${created.contact.id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    assert.equal(deleted.status, 204);
    assert.equal(contacts.length, 1);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
