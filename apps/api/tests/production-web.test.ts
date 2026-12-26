import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import pino from "pino";

import { createApp } from "../src/app.js";
import { readConfig } from "../src/lib/config.js";

const config = readConfig({
  ADMIN_USERNAME: "operator",
  ADMIN_PASSWORD_SALT: "0123456789abcdef0123456789abcdef",
  ADMIN_PASSWORD_HASH: "a".repeat(128),
  SESSION_SECRET: "s".repeat(64),
  NODE_ENV: "production",
  AMAZI_PUBLIC_URL:
    "https://f7c2e18a-e7c6-4c7f-a82d-fb2469f58f18.projects.8evo.ru",
  WEB_ORIGINS: "https://xn--80aaqee0af0agw9gwb.xn--p1ai",
});

test("production serves SPA routes and assets without exposing API data", async () => {
  const assetsDirectory = await mkdtemp(join(tmpdir(), "life-samurai-web-"));
  await mkdir(join(assetsDirectory, "assets"));
  await writeFile(join(assetsDirectory, "index.html"), "<main>login</main>");
  await writeFile(join(assetsDirectory, "assets", "app.js"), "console.log(1)");

  const app = createApp({
    config,
    logger: pino({ enabled: false }),
    webAssetsDirectory: assetsDirectory,
  });
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    for (const path of ["/", "/clients", "/projects", "/money"]) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 200, path);
      assert.equal(await response.text(), "<main>login</main>", path);
    }

    const asset = await fetch(`${baseUrl}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.equal(await asset.text(), "console.log(1)");

    const privateData = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(privateData.status, 401);

    const allowedOriginSession = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Origin: "https://xn--80aaqee0af0agw9gwb.xn--p1ai" },
    });
    assert.equal(allowedOriginSession.status, 401);
    assert.equal(
      allowedOriginSession.headers.get("access-control-allow-origin"),
      "https://xn--80aaqee0af0agw9gwb.xn--p1ai",
    );

    const allowedProductionOriginSession = await fetch(
      `${baseUrl}/api/auth/session`,
      {
        headers: {
          Origin:
            "https://f7c2e18a-e7c6-4c7f-a82d-fb2469f58f18.projects.8evo.ru",
        },
      },
    );
    assert.equal(allowedProductionOriginSession.status, 401);
    assert.equal(
      allowedProductionOriginSession.headers.get("access-control-allow-origin"),
      "https://f7c2e18a-e7c6-4c7f-a82d-fb2469f58f18.projects.8evo.ru",
    );

    const unknownApiRoute = await fetch(`${baseUrl}/api/unknown`);
    assert.equal(unknownApiRoute.status, 404);
    assert.equal((await unknownApiRoute.json()).error.code, "NOT_FOUND");

    const missingAsset = await fetch(`${baseUrl}/assets/missing.js`);
    assert.equal(missingAsset.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await rm(assetsDirectory, { recursive: true, force: true });
  }
});
