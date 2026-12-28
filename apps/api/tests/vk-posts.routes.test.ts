import express from "express";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import {
  createAdminCookie,
  createAdminSessionToken,
  requireAdmin,
} from "../src/features/auth/auth.security.js";
import { createVkPostsRouter } from "../src/features/workspace/vk-posts.routes.js";
import type { AppConfig } from "../src/lib/config.js";
import { readConfig } from "../src/lib/config.js";
import type { DatabaseClient } from "../src/lib/database/database.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const communityId = 244603599;
const userToken = "vk-user-test-secret";
const storageToken = "storage-test-secret";
const workId = "8fdb9b25-fdce-47a6-95e6-94483cde1a6f";
const storageObjectId = "dc61a018-b7b3-495e-8eeb-1a78ff6a9530";

const createTestServer = (options?: {
  readonly fetcher?: typeof fetch;
  readonly configured?: boolean;
  readonly works?: readonly Record<string, unknown>[];
  readonly storage?: AppConfig["storage"];
}) => {
  const sessionSecret = randomBytes(48).toString("base64url");
  const config = readConfig({
    ADMIN_USERNAME: "operator",
    ADMIN_PASSWORD_SALT: "a".repeat(32),
    ADMIN_PASSWORD_HASH: "b".repeat(128),
    SESSION_SECRET: sessionSecret,
    NODE_ENV: "test",
    WEB_ORIGINS: "http://127.0.0.1:5173",
  });
  const works = options?.works ?? [];
  const database = {
    workspacePortfolioItem: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        works.filter(
          (work) =>
            work.active === true && where.id.in.includes(String(work.id)),
        ),
    },
  } as unknown as DatabaseClient;
  const app = express();
  app.use(express.json());
  const privateWorkspace = express.Router();
  privateWorkspace.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(
    "/vk/posts",
    createVkPostsRouter({
      database,
      storage: options?.storage ?? {
        apiUrl: undefined,
        projectToken: undefined,
      },
      vk: {
        userAccessToken: options?.configured === false ? undefined : userToken,
        communityId,
      },
      fetcher: options?.fetcher,
    }),
  );
  app.use("/api/workspace", privateWorkspace);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;

  return {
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

const postBody = (overrides: Record<string, unknown> = {}) => ({
  requestId: "3d661251-3c2a-4a88-8ac1-98f4b92cde82",
  message: "Показываю новый пример работы.",
  workIds: [],
  publishAt: null,
  ...overrides,
});

test("VK post creation stays admin-only and uses the configured user token", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (input, init) => {
    calls += 1;
    const url = String(input);
    assert.equal(url, "https://api.vk.com/method/wall.post");
    assert.equal(url.includes(userToken), false);
    assert.equal(init?.method, "POST");
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get("access_token"), userToken);
    assert.equal(body.get("owner_id"), String(-communityId));
    assert.equal(body.get("from_group"), "1");
    assert.equal(body.get("friends_only"), "0");
    assert.equal(body.get("message"), "Показываю новый пример работы.");
    assert.equal(body.get("guid"), postBody().requestId);
    return new Response(JSON.stringify({ response: { post_id: 1234 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const fixture = createTestServer({ fetcher });
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/vk/posts`;
    const unauthorized = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(postBody()),
    });
    assert.equal(unauthorized.status, 401);
    assert.equal(calls, 0);

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Cookie: fixture.cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(postBody()),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      postId: 1234,
      scheduledAt: null,
      postUrl: `https://vk.ru/wall-${communityId}_1234`,
    });
    assert.equal(calls, 1);
  } finally {
    await fixture.close();
  }
});

test("publishing stays disabled without a user token", async () => {
  let calls = 0;
  const fixture = createTestServer({
    configured: false,
    fetcher: async () => {
      calls += 1;
      throw new Error("VK should not be called without a user token.");
    },
  });
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/posts`,
      {
        method: "POST",
        headers: {
          Cookie: fixture.cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(postBody()),
      },
    );
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.equal(body.includes(userToken), false);
    assert.equal(calls, 0);
  } finally {
    await fixture.close();
  }
});

test("publishing status is admin-only and does not expose credentials", async () => {
  const fixture = createTestServer({
    storage: {
      apiUrl: "https://storage.example.test",
      projectToken: storageToken,
    },
  });
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/vk/posts/status`;
    const unauthorized = await fetch(url);
    assert.equal(unauthorized.status, 401);

    const response = await fetch(url, {
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.text();
    assert.deepEqual(JSON.parse(body), {
      publishingConfigured: true,
      photoPublishingConfigured: true,
    });
    assert.equal(body.includes(userToken), false);
    assert.equal(body.includes(storageToken), false);
  } finally {
    await fixture.close();
  }
});

test("scheduled publication sends publish_date in Unix seconds", async () => {
  let calledBody: URLSearchParams | undefined;
  const publishAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const fetcher: typeof fetch = async (_input, init) => {
    calledBody = new URLSearchParams(String(init?.body));
    return new Response(JSON.stringify({ response: { post_id: 1357 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const fixture = createTestServer({ fetcher });
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/posts`,
      {
        method: "POST",
        headers: {
          Cookie: fixture.cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(postBody({ publishAt })),
      },
    );
    assert.equal(response.status, 201);
    assert.equal(
      calledBody?.get("publish_date"),
      String(Math.floor(Date.parse(publishAt) / 1000)),
    );
    assert.equal(calledBody?.get("message"), "Показываю новый пример работы.");
    assert.equal((await response.json()).scheduledAt, publishAt);
  } finally {
    await fixture.close();
  }
});

test("past schedule and unavailable portfolio work are rejected before VK calls", async () => {
  let calls = 0;
  const fixture = createTestServer({
    fetcher: async () => {
      calls += 1;
      throw new Error("Invalid requests must not reach VK.");
    },
  });
  try {
    const url = `${await fixture.baseUrl()}/api/workspace/vk/posts`;
    const headers = {
      Cookie: fixture.cookie,
      "Content-Type": "application/json",
    };
    const tooSoon = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(
        postBody({ publishAt: new Date(Date.now() + 60_000).toISOString() }),
      ),
    });
    assert.equal(tooSoon.status, 400);

    const missingWork = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(postBody({ workIds: [workId] })),
    });
    assert.equal(missingWork.status, 400);
    assert.equal(calls, 0);
  } finally {
    await fixture.close();
  }
});

test("selected portfolio photo is verified, uploaded to VK and attached to the post", async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p1sAAAAASUVORK5CYII=",
    "base64",
  );
  const work = {
    id: workId,
    title: "Лендинг мастерской",
    description: "Демонстрация адаптивной структуры.",
    active: true,
    imageStorageObjectId: storageObjectId,
    imageContentType: "image/png",
    imageSizeBytes: BigInt(png.length),
  };
  const storage: AppConfig["storage"] = {
    apiUrl: "https://storage.example.test",
    projectToken: storageToken,
  };
  const calls: string[] = [];
  let savedPhotoId = "";
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url === `https://storage.example.test/objects/${storageObjectId}`) {
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        `Bearer ${storageToken}`,
      );
      return new Response(png, { status: 200 });
    }
    if (url === "https://api.vk.com/method/photos.getWallUploadServer") {
      return new Response(
        JSON.stringify({
          response: { upload_url: "https://pu.vk.com/upload" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url === "https://pu.vk.com/upload") {
      assert.ok(init?.body instanceof FormData);
      const image = (init.body as FormData).get("photo");
      assert.ok(image instanceof Blob);
      assert.equal(image.type, "image/png");
      assert.equal(image.size, png.length);
      return new Response(
        JSON.stringify({
          server: 899,
          photo: "upload-value",
          hash: "upload-hash",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url === "https://api.vk.com/method/photos.saveWallPhoto") {
      const form = new URLSearchParams(String(init?.body));
      assert.equal(form.get("access_token"), userToken);
      assert.equal(form.get("group_id"), String(communityId));
      assert.equal(form.get("server"), "899");
      assert.equal(form.get("photo"), "upload-value");
      assert.equal(form.get("hash"), "upload-hash");
      return new Response(
        JSON.stringify({ response: [{ id: 777, owner_id: -communityId }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url === "https://api.vk.com/method/wall.post") {
      const form = new URLSearchParams(String(init?.body));
      savedPhotoId = form.get("attachments") ?? "";
      return new Response(JSON.stringify({ response: { post_id: 2468 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected test URL: ${url}`);
  };
  const fixture = createTestServer({ fetcher, works: [work], storage });
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/posts`,
      {
        method: "POST",
        headers: {
          Cookie: fixture.cookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(postBody({ message: "", workIds: [workId] })),
      },
    );
    assert.equal(response.status, 201);
    assert.equal(savedPhotoId, `photo-${communityId}_777`);
    assert.deepEqual(calls, [
      `https://api.vk.com/method/photos.getWallUploadServer`,
      `https://storage.example.test/objects/${storageObjectId}`,
      "https://pu.vk.com/upload",
      "https://api.vk.com/method/photos.saveWallPhoto",
      "https://api.vk.com/method/wall.post",
    ]);
  } finally {
    await fixture.close();
  }
});
