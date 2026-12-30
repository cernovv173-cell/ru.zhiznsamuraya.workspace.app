import express, { type Express } from "express";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  type AdminRole,
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
  requireWorkspaceRole,
} from "../src/features/auth/auth.security.js";
import { createAndroidUpdatesRouter } from "../src/features/workspace/android-updates.routes.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: "a".repeat(32),
  ADMIN_PASSWORD_HASH: "b".repeat(128),
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  NODE_ENV: "test",
  WEB_ORIGINS: "http://127.0.0.1:5173",
});

const createFixture = () => {
  const settings = new Map<
    string,
    { key: string; value: unknown; updatedAt: Date }
  >();
  const users = new Map<
    string,
    { id: string; username: string; role: AdminRole; active: boolean }
  >();
  const objects = new Map<string, Uint8Array>();
  const uniqueError = () =>
    Object.assign(new Error("Unique key conflict"), { code: "P2002" });

  const database = {
    appSetting: {
      findMany: async ({ where }: { where: { key: { startsWith: string } } }) =>
        [...settings.values()].filter((record) =>
          record.key.startsWith(where.key.startsWith),
        ),
      findUnique: async ({ where }: { where: { key: string } }) =>
        settings.get(where.key) ?? null,
      create: async ({ data }: { data: { key: string; value: unknown } }) => {
        if (settings.has(data.key)) throw uniqueError();
        const record = { ...data, updatedAt: new Date() };
        settings.set(data.key, record);
        return record;
      },
      update: async ({
        where,
        data,
      }: {
        where: { key: string };
        data: { value: unknown };
      }) => {
        const current = settings.get(where.key);
        if (!current) throw new Error("Missing app setting");
        const record = { ...current, value: data.value, updatedAt: new Date() };
        settings.set(where.key, record);
        return record;
      },
    },
    workspaceAdminUser: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        users.get(where.id) ?? null,
    },
  } as unknown as DatabaseClient;

  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url.endsWith("/objects") && method === "POST") {
      const id = randomUUID();
      const body = init.body as Uint8Array;
      objects.set(id, Uint8Array.from(body));
      return new Response(JSON.stringify({ id }), { status: 201 });
    }
    const id = url.split("/").at(-1) ?? "";
    if (method === "DELETE") {
      objects.delete(id);
      return new Response(null, { status: 204 });
    }
    const body = objects.get(id);
    return body
      ? new Response(body, { status: 200 })
      : new Response(null, { status: 404 });
  };

  const app: Express = express();
  app.use(express.json());
  const workspace = express.Router();
  workspace.use(requireAdmin(config.auth, database));
  workspace.use(requireWorkspaceRole());
  workspace.use(
    createAndroidUpdatesRouter({
      database,
      storage: {
        apiUrl: "https://storage.example.test",
        projectToken: "test-storage-token",
      },
      fetcher,
    }),
  );
  app.use("/api/workspace", workspace);
  app.use(errorHandler);

  for (const role of ["OWNER", "EDITOR", "FINANCE", "VIEWER"] as const) {
    const user = {
      id: `user-${role.toLowerCase()}`,
      username: role.toLowerCase(),
      role,
      active: true,
    };
    users.set(user.id, user);
  }

  const cookieFor = (role: AdminRole) => {
    const userId = `user-${role.toLowerCase()}`;
    const token = createAdminSessionToken(
      config.auth.sessionSecret,
      Date.now(),
      {
        userId,
        username: role.toLowerCase(),
        role,
      },
    );
    return createAdminCookie(token, false);
  };

  return { app, cookieFor, objects, settings };
};

const withServer = async (
  callback: (
    baseUrl: string,
    fixture: ReturnType<typeof createFixture>,
  ) => Promise<void>,
) => {
  const fixture = createFixture();
  const server = fixture.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  try {
    await callback(`http://127.0.0.1:${address.port}/api/workspace`, fixture);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
};

test("Android release history and APK downloads require an authenticated admin", async () => {
  await withServer(async (baseUrl) => {
    const list = await fetch(`${baseUrl}/android-updates`);
    assert.equal(list.status, 401);
    const latest = await fetch(`${baseUrl}/android-updates/latest`);
    assert.equal(latest.status, 401);
    const upload = await fetch(`${baseUrl}/android-updates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        versionCode: 2,
        versionName: "1.1.0",
        releaseNotes: "Исправления.",
      }),
    });
    assert.equal(upload.status, 401);
  });
});

test("owners can upload, list, deactivate, and download private APK releases", async () => {
  await withServer(async (baseUrl, fixture) => {
    const ownerCookie = fixture.cookieFor("OWNER");
    const created = await fetch(`${baseUrl}/android-updates`, {
      method: "POST",
      headers: {
        Cookie: ownerCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        versionCode: 2,
        versionName: "1.1.0",
        releaseNotes: "Улучшена работа экрана входа.\nИсправлены ошибки.",
      }),
    });
    assert.equal(created.status, 201);
    const draft = (await created.json()) as {
      release: { ready: boolean; packageName: string };
    };
    assert.equal(draft.release.ready, false);
    assert.equal(draft.release.packageName, "ru.zhiznsamuraya.workspace.app");

    const apk = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02, 0x03, 0x04]);
    const uploaded = await fetch(`${baseUrl}/android-updates/2/apk`, {
      method: "PUT",
      headers: {
        Cookie: ownerCookie,
        "Content-Type": "application/octet-stream",
      },
      body: apk,
    });
    assert.equal(uploaded.status, 200);
    const uploadedPayload = (await uploaded.json()) as {
      release: {
        ready: boolean;
        sizeBytes: number;
        sha256: string;
        downloadUrl: string;
      };
    };
    assert.equal(uploadedPayload.release.ready, true);
    assert.equal(uploadedPayload.release.sizeBytes, apk.length);
    assert.equal(uploadedPayload.release.sha256.length, 64);
    assert.equal(
      uploadedPayload.release.downloadUrl,
      "/api/workspace/android-updates/2/apk",
    );
    assert.equal(fixture.objects.size, 1);

    const latest = await fetch(`${baseUrl}/android-updates/latest`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(latest.status, 200);
    const latestPayload = (await latest.json()) as {
      release: { versionCode: number; releaseNotes: string };
    };
    assert.equal(latestPayload.release.versionCode, 2);
    assert.match(latestPayload.release.releaseNotes, /Исправлены ошибки/u);

    const privateDownload = await fetch(`${baseUrl}/android-updates/2/apk`);
    assert.equal(privateDownload.status, 401);
    const download = await fetch(`${baseUrl}/android-updates/2/apk`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("cache-control"), "no-store");
    assert.equal(
      download.headers.get("content-type"),
      "application/vnd.android.package-archive",
    );
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), apk);

    const deactivated = await fetch(`${baseUrl}/android-updates/2`, {
      method: "PATCH",
      headers: {
        Cookie: ownerCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ active: false }),
    });
    assert.equal(deactivated.status, 200);
    const noActiveRelease = await fetch(`${baseUrl}/android-updates/latest`, {
      headers: { Cookie: ownerCookie },
    });
    assert.deepEqual(await noActiveRelease.json(), { release: null });
  });
});

test("only the owner can create or upload an Android release", async () => {
  await withServer(async (baseUrl) => {
    const editorCookie = (() => {
      const token = createAdminSessionToken(
        config.auth.sessionSecret,
        Date.now(),
        {
          userId: "user-editor",
          username: "editor",
          role: "EDITOR",
        },
      );
      return createAdminCookie(token, false);
    })();
    const create = await fetch(`${baseUrl}/android-updates`, {
      method: "POST",
      headers: {
        Cookie: editorCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        versionCode: 2,
        versionName: "1.1.0",
        releaseNotes: "Исправления.",
      }),
    });
    assert.equal(create.status, 403);
    assert.equal((await create.json()).error.code, "ROLE_FORBIDDEN");
  });
});

test("release creation requires increasing version codes and APK bytes", async () => {
  await withServer(async (baseUrl, fixture) => {
    const ownerCookie = fixture.cookieFor("OWNER");
    const headers = {
      Cookie: ownerCookie,
      "Content-Type": "application/json",
    };
    const created = await fetch(`${baseUrl}/android-updates`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        versionCode: 7,
        versionName: "2.0.0",
        releaseNotes: "Новые функции.",
      }),
    });
    assert.equal(created.status, 201);

    const duplicateOrOlder = await fetch(`${baseUrl}/android-updates`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        versionCode: 7,
        versionName: "2.0.1",
        releaseNotes: "Новые функции.",
      }),
    });
    assert.equal(duplicateOrOlder.status, 409);

    const invalidApk = await fetch(`${baseUrl}/android-updates/7/apk`, {
      method: "PUT",
      headers: {
        Cookie: ownerCookie,
        "Content-Type": "application/octet-stream",
      },
      body: new TextEncoder().encode("это не APK"),
    });
    assert.equal(invalidApk.status, 415);
    assert.equal(fixture.objects.size, 0);
  });
});
