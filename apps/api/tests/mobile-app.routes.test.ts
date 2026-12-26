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
import type { AndroidRelease } from "../src/features/mobile-app/android-release.js";
import { createMobileAppRouter } from "../src/features/mobile-app/mobile-app.routes.js";
import { readConfig } from "../src/lib/config.js";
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
const apkBytes = Uint8Array.from(randomBytes(4096));
const release: AndroidRelease = {
  version: "1.0.0",
  buildNumber: 1,
  packageName: "ru.zhiznsamuraya.workspace.app",
  fileName: "zhizn-samuraya-1.0.0.apk",
  storageObjectId: randomUUID(),
  sizeBytes: apkBytes.length,
  sha256: "0".repeat(64),
  minAndroidVersion: "7.0",
  builtAt: "2026-12-26T17:00:00.000Z",
};

const startServer = async (options: {
  release: AndroidRelease | null;
  storedBytes?: Uint8Array;
}) => {
  const requestedUrls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    requestedUrls.push(String(input));
    const bytes = options.storedBytes ?? apkBytes;
    return new Response(bytes, {
      status: 200,
      headers: { "Content-Length": String(bytes.length) },
    });
  };
  const app = express();
  const privateWorkspace = express.Router();
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(
    createMobileAppRouter({
      storage: {
        apiUrl: "https://storage.example.test/",
        projectToken: "test-only-storage-token",
      },
      release: options.release,
      fetcher,
    }),
  );
  app.use("/api/workspace", privateWorkspace);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const cookie = createAdminCookie(
    createAdminSessionToken(sessionSecret),
    false,
  ).split(";", 1)[0]!;
  return {
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workspace/mobile-app/android`,
    cookie,
    requestedUrls,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};

test("the Android build is private and streams from managed storage", async () => {
  const server = await startServer({ release });
  try {
    assert.equal((await fetch(server.baseUrl)).status, 401);
    assert.equal((await fetch(`${server.baseUrl}/download`)).status, 401);
    assert.equal(server.requestedUrls.length, 0);

    const info = await fetch(server.baseUrl, {
      headers: { Cookie: server.cookie },
    });
    assert.equal(info.status, 200);
    const payload = (await info.json()) as { release: Record<string, unknown> };
    assert.equal(payload.release.version, "1.0.0");
    assert.equal(payload.release.sizeBytes, apkBytes.length);
    assert.equal("storageObjectId" in payload.release, false);

    const downloaded = await fetch(`${server.baseUrl}/download`, {
      headers: { Cookie: server.cookie },
    });
    assert.equal(downloaded.status, 200);
    assert.equal(
      downloaded.headers.get("content-type"),
      "application/vnd.android.package-archive",
    );
    assert.equal(
      downloaded.headers.get("content-disposition"),
      "attachment; filename*=UTF-8''zhizn-samuraya-1.0.0.apk",
    );
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), apkBytes);
    assert.deepEqual(server.requestedUrls, [
      `https://storage.example.test/objects/${release.storageObjectId}`,
    ]);
  } finally {
    await server.close();
  }
});

test("missing or damaged Android builds are reported instead of served", async () => {
  const empty = await startServer({ release: null });
  try {
    const info = await fetch(empty.baseUrl, {
      headers: { Cookie: empty.cookie },
    });
    assert.deepEqual(await info.json(), { release: null });
    const missing = await fetch(`${empty.baseUrl}/download`, {
      headers: { Cookie: empty.cookie },
    });
    assert.equal(missing.status, 404);
  } finally {
    await empty.close();
  }

  const damaged = await startServer({
    release,
    storedBytes: apkBytes.subarray(0, 100),
  });
  try {
    const response = await fetch(`${damaged.baseUrl}/download`, {
      headers: { Cookie: damaged.cookie },
    });
    assert.equal(response.status, 502);
  } finally {
    await damaged.close();
  }
});
