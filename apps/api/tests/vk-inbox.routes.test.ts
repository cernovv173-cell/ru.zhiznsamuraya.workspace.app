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
import { createVkInboxRouter } from "../src/features/workspace/vk-inbox.routes.js";
import { readConfig } from "../src/lib/config.js";
import { errorHandler } from "../src/lib/http/error-handler.js";

const createTestServer = (fetcher: typeof fetch, configured = true) => {
  const sessionSecret = randomBytes(48).toString("base64url");
  const config = readConfig({
    ADMIN_USERNAME: "operator",
    ADMIN_PASSWORD_SALT: "a".repeat(32),
    ADMIN_PASSWORD_HASH: "b".repeat(128),
    SESSION_SECRET: sessionSecret,
    NODE_ENV: "test",
    WEB_ORIGINS: "http://127.0.0.1:5173",
  });
  const app = express();
  const privateWorkspace = express.Router();
  privateWorkspace.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  privateWorkspace.use(requireAdmin(config.auth));
  privateWorkspace.use(
    "/vk",
    createVkInboxRouter({
      vk: {
        communityAccessToken: configured ? "vk-test-secret" : undefined,
        userAccessToken: undefined,
        communityId: configured ? 244603599 : undefined,
      },
      fetcher,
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

test("VK inbox is private, no-store and never returns its access token", async () => {
  const fetcher: typeof fetch = async () => {
    throw new Error("The status route must not call VK.");
  };
  const fixture = createTestServer(fetcher);
  try {
    const baseUrl = await fixture.baseUrl();
    const url = `${baseUrl}/api/workspace/vk/status`;
    const unauthorized = await fetch(url);
    assert.equal(unauthorized.status, 401);
    assert.equal(unauthorized.headers.get("cache-control"), "no-store");

    const response = await fetch(url, {
      headers: { Cookie: fixture.cookie },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.deepEqual(body, {
      configured: true,
      communityId: 244603599,
      publishingConfigured: false,
      photoPublishingConfigured: false,
    });
    assert.equal(JSON.stringify(body).includes("vk-test-secret"), false);
  } finally {
    await fixture.close();
  }
});

test("conversation output is reduced to safe fields and uses the group token privately", async () => {
  let calledUrl = "";
  let calledInit: RequestInit | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    calledUrl = String(input);
    calledInit = init;
    return new Response(
      JSON.stringify({
        response: {
          count: 1,
          profiles: [
            {
              id: 501,
              first_name: "Анна",
              last_name: "Иванова",
              photo_100: "https://private.example/avatar.jpg",
            },
          ],
          groups: [],
          items: [
            {
              conversation: {
                peer: { id: 501, type: "user", extra_private: "drop" },
                unread_count: 2,
              },
              last_message: {
                text: "Нужен сайт для мастерской",
                date: 1_800_000_000,
                attachments: [
                  { type: "doc", access_key: "hidden-attachment-key" },
                ],
                secret_field: "drop",
              },
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const fixture = createTestServer(fetcher);
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/conversations`,
      { headers: { Cookie: fixture.cookie } },
    );
    assert.equal(response.status, 200);
    assert.equal(
      calledUrl,
      "https://api.vk.com/method/messages.getConversations",
    );
    assert.equal(calledInit?.method, "POST");
    const form = new URLSearchParams(String(calledInit?.body));
    assert.equal(form.get("group_id"), "244603599");
    assert.equal(form.get("access_token"), "vk-test-secret");
    assert.equal(form.get("count"), "50");
    assert.equal(calledUrl.includes("vk-test-secret"), false);
    const responseText = await response.text();
    assert.deepEqual(JSON.parse(responseText), {
      conversations: [
        {
          peerId: 501,
          peerType: "user",
          displayName: "Анна Иванова",
          unreadCount: 2,
          lastMessage: {
            text: "Нужен сайт для мастерской",
            date: 1_800_000_000,
            hasAttachment: true,
          },
        },
      ],
    });
    assert.equal(responseText.includes("hidden-attachment-key"), false);
    assert.equal(responseText.includes("private.example"), false);
  } finally {
    await fixture.close();
  }
});

test("history is read-only and does not expose VK attachment objects", async () => {
  let calledInit: RequestInit | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    calledInit = init;
    return new Response(
      JSON.stringify({
        response: {
          count: 1,
          items: [
            {
              id: 982,
              date: 1_800_000_010,
              from_id: 501,
              out: 0,
              text: "Добрый день",
              attachments: [
                {
                  type: "photo",
                  photo: {
                    sizes: [{ url: "https://private.example/photo.jpg" }],
                  },
                },
              ],
              private_field: "drop",
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const fixture = createTestServer(fetcher);
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/conversations/501/messages`,
      { headers: { Cookie: fixture.cookie } },
    );
    assert.equal(response.status, 200);
    const form = new URLSearchParams(String(calledInit?.body));
    assert.equal(form.get("peer_id"), "501");
    assert.equal(form.get("group_id"), "244603599");
    assert.equal(form.get("rev"), "1");
    assert.equal(form.get("extended"), "0");
    assert.deepEqual(await response.json(), {
      messages: [
        {
          id: 982,
          fromId: 501,
          date: 1_800_000_010,
          text: "Добрый день",
          isOutgoing: false,
          hasAttachment: true,
        },
      ],
    });
  } finally {
    await fixture.close();
  }
});

test("VK error payloads and invalid peer IDs are handled without leaking details", async () => {
  let fetchCalls = 0;
  const fetcher: typeof fetch = async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        error: {
          error_code: 5,
          error_msg: "raw-vk-response-with-vk-test-secret",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const fixture = createTestServer(fetcher);
  try {
    const baseUrl = await fixture.baseUrl();
    const headers = { Cookie: fixture.cookie };
    const invalidPeer = await fetch(
      `${baseUrl}/api/workspace/vk/conversations/0/messages`,
      { headers },
    );
    assert.equal(invalidPeer.status, 400);
    assert.equal(fetchCalls, 0);

    const failedRequest = await fetch(
      `${baseUrl}/api/workspace/vk/conversations`,
      { headers },
    );
    assert.equal(failedRequest.status, 502);
    const body = await failedRequest.text();
    assert.equal(body.includes("raw-vk-response-with-vk-test-secret"), false);
    assert.equal(body.includes("vk-test-secret"), false);
    assert.equal(fetchCalls, 1);
  } finally {
    await fixture.close();
  }
});

test("unconfigured VK credentials are reported without an external request", async () => {
  const fetcher: typeof fetch = async () => {
    throw new Error("The unconfigured route must not call VK.");
  };
  const fixture = createTestServer(fetcher, false);
  try {
    const response = await fetch(
      `${await fixture.baseUrl()}/api/workspace/vk/conversations`,
      { headers: { Cookie: fixture.cookie } },
    );
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
  } finally {
    await fixture.close();
  }
});
