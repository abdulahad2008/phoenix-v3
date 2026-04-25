import { describe, it, expect, vi, afterEach } from "vitest";
import { resolveByInstagramAccount } from "../src/instagram/brand-resolver.js";

// Mock fetch globally for these tests
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("resolveByInstagramAccount", () => {
  it("returns brand slug when API finds a match", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ brandSlug: "wolteruz" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await resolveByInstagramAccount("17841462348276269", {
      apiUrl: "http://localhost:8080",
    });
    expect(result).toBe("wolteruz");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "http://localhost:8080/api/channels/resolve?instagram_account_id=17841462348276269",
      expect.any(Object)
    );
  });

  it("returns null when API returns 404", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "Not found" }), { status: 404 })
    );

    const result = await resolveByInstagramAccount("unknown123", {
      apiUrl: "http://localhost:8080",
    });
    expect(result).toBeNull();
  });

  it("returns null when API call fails", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("Connection refused");
    });

    const result = await resolveByInstagramAccount("17841462348276269", {
      apiUrl: "http://localhost:8080",
    });
    expect(result).toBeNull();
  });
});
