import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchJson } from "./fetchJson";

const url = "https://api.example.com/items";

describe("fetchJson", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serializes JSON and forwards the abort signal and headers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ id: 1 }));
    vi.stubGlobal("fetch", fetch);
    const { signal } = new AbortController();
    const body = { label: "Item" };
    await expect(
      fetchJson(url, { signal, method: "POST", body, headers: { "X-Source": "app" } }),
    ).resolves.toEqual({ id: 1 });
    const [endpoint, init] = fetch.mock.calls[0]!;
    expect(endpoint).toBe(url);
    expect(init?.body).toBe(JSON.stringify(body));
    expect(init?.signal).toBe(signal);
    const headers = new Headers(init?.headers);
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-Source")).toBe("app");
  });

  it("preserves the HTTP status and API error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ message: "Unavailable" }, { status: 503 })),
    );
    await expect(fetchJson(url)).rejects.toMatchObject({ status: 503, message: "Unavailable" });
  });

  it("returns null for empty responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(fetchJson(url, { method: "DELETE" })).resolves.toBeNull();
  });
});
