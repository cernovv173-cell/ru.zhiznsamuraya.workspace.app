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
import {
  createPortfolioRouter,
  createPublicPortfolioRouter,
} from "../src/features/workspace/portfolio.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

type PortfolioItemRecord = {
  id: string;
  title: string;
  badge: string;
  description: string;
  highlights: string[];
  imageStorageObjectId: string | null;
  imageName: string | null;
  imageContentType: string | null;
  imageSizeBytes: bigint | null;
  imagePath: string | null;
  active: boolean;
  position: number;
  createdAt: Date;
  updatedAt: Date;
};

const createTestServer = () => {
  const sessionSecret = randomBytes(48).toString("base64url");
  const config = readConfig({
    ADMIN_USERNAME: "operator",
    ADMIN_PASSWORD_SALT: "a".repeat(32),
    ADMIN_PASSWORD_HASH: "b".repeat(128),
    SESSION_SECRET: sessionSecret,
    NODE_ENV: "test",
    WEB_ORIGINS: "http://127.0.0.1:5173",
  });
  const items: PortfolioItemRecord[] = [];
  const storageObjects = new Map<string, Uint8Array>();
  const database = {
    workspacePortfolioItem: {
      findMany: async ({ where }: { where?: { active?: boolean } }) =>
        items.filter(
          (item) => where?.active === undefined || item.active === where.active,
        ),
      findUnique: async ({ where }: { where: { id: string } }) =>
        items.find((item) => item.id === where.id) ?? null,
      findFirst: async ({
        where,
      }: {
        where: { id?: string; active?: boolean; imageStorageObjectId?: string };
      }) =>
        items.find(
          (item) =>
            (where.id === undefined || item.id === where.id) &&
            (where.active === undefined || item.active === where.active) &&
            (where.imageStorageObjectId === undefined ||
              item.imageStorageObjectId === where.imageStorageObjectId),
        ) ?? null,
      create: async ({
        data,
      }: {
        data: Omit<
          PortfolioItemRecord,
          | "id"
          | "createdAt"
          | "updatedAt"
          | "imageStorageObjectId"
          | "imageName"
          | "imageContentType"
          | "imageSizeBytes"
          | "imagePath"
        >;
      }) => {
        const now = new Date();
        const item: PortfolioItemRecord = {
          ...data,
          id: randomUUID(),
          imageStorageObjectId: null,
          imageName: null,
          imageContentType: null,
          imageSizeBytes: null,
          imagePath: null,
          createdAt: now,
          updatedAt: now,
        };
        items.push(item);
        return item;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<PortfolioItemRecord>;
      }) => {
        const item = items.find((record) => record.id === where.id);
        if (!item)
          throw Object.assign(new Error("Not found"), { code: "P2025" });
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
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
    createPortfolioRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "test-only-storage-token",
      },
      fetcher,
    }),
  );
  app.use("/api/workspace", privateWorkspace);
  app.use(
    "/api/public/portfolio",
    createPublicPortfolioRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "test-only-storage-token",
      },
      fetcher,
    }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
    items,
    storageObjects,
    server,
    cookie,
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

test("portfolio examples are admin-managed, safely imaged and publicly filtered", async () => {
  const fixture = createTestServer();
  try {
    const baseUrl = await fixture.baseUrl();
    const adminUrl = `${baseUrl}/api/workspace/portfolio`;
    const publicUrl = `${baseUrl}/api/public/portfolio`;
    assert.equal((await fetch(adminUrl)).status, 401);

    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const invalid = await fetch(adminUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "Без описания" }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(fixture.items.length, 0);

    const created = await fetch(adminUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Сайт для мастерской",
        badge: "Демонстрационный проект",
        description: "Небольшой сайт с понятным рассказом об услугах.",
        highlights: ["Адаптирован для телефона", "Есть форма обращения"],
        active: true,
        position: 0,
      }),
    });
    assert.equal(created.status, 201);
    const createdPayload = (await created.json()) as {
      item: { id: string; imageUrl: string | null };
    };
    const itemId = createdPayload.item.id;
    assert.equal(createdPayload.item.imageUrl, null);

    const invalidImage = await fetch(`${adminUrl}/${itemId}/image`, {
      method: "POST",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/octet-stream",
        "X-Portfolio-Image-Name": encodeURIComponent("fake.jpg"),
        "X-Portfolio-Image-Content-Type": encodeURIComponent("image/jpeg"),
      },
      body: new Uint8Array([1, 2, 3, 4]),
    });
    assert.equal(invalidImage.status, 415);
    assert.equal(fixture.storageObjects.size, 0);

    const imageBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01,
    ]);
    const uploaded = await fetch(`${adminUrl}/${itemId}/image`, {
      method: "POST",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/octet-stream",
        "X-Portfolio-Image-Name": encodeURIComponent("cover.png"),
        "X-Portfolio-Image-Content-Type": encodeURIComponent("image/png"),
      },
      body: imageBytes,
    });
    assert.equal(uploaded.status, 200);
    const uploadedPayload = (await uploaded.json()) as {
      item: { imageUrl: string; imageStorageObjectId?: string };
    };
    assert.equal(uploadedPayload.item.imageStorageObjectId, undefined);
    assert.equal(
      uploadedPayload.item.imageUrl,
      `/api/public/portfolio/${itemId}/image`,
    );

    const publicList = await fetch(publicUrl);
    assert.equal(publicList.status, 200);
    assert.equal(publicList.headers.get("cache-control"), "no-store");
    assert.equal(publicList.headers.get("x-content-type-options"), "nosniff");
    const publicPayload = (await publicList.json()) as {
      items: Array<{ id: string; title: string; imageUrl: string }>;
    };
    assert.deepEqual(
      publicPayload.items.map((item) => item.id),
      [itemId],
    );
    assert.equal(
      publicPayload.items[0]?.imageUrl,
      uploadedPayload.item.imageUrl,
    );

    const publicImage = await fetch(
      `${baseUrl}${uploadedPayload.item.imageUrl}`,
    );
    assert.equal(publicImage.status, 200);
    assert.equal(publicImage.headers.get("content-type"), "image/png");
    assert.deepEqual(
      new Uint8Array(await publicImage.arrayBuffer()),
      imageBytes,
    );

    const archived = await fetch(`${adminUrl}/${itemId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ active: false }),
    });
    assert.equal(archived.status, 200);
    const publicAfterArchive = await fetch(publicUrl);
    assert.deepEqual(await publicAfterArchive.json(), { items: [] });
    assert.equal(
      (await fetch(`${baseUrl}${uploadedPayload.item.imageUrl}`)).status,
      404,
    );
  } finally {
    await fixture.close();
  }
});
