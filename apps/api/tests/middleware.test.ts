import { describe, it, expect } from "vitest";
import { createApp } from "../src/index.js";

describe("Middleware", () => {
  // Test security headers
  it("returns security headers", async () => {
    const app = createApp();
    const res = await app.request("/health");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });

  // Test CORS
  it("returns CORS headers for allowed origin", async () => {
    const app = createApp();
    const res = await app.request("/health", {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:3000");
  });

  // Test rate limit headers (use non-health endpoint since health is exempt)
  it("returns rate limit headers", async () => {
    const app = createApp();
    const res = await app.request("/api/brands");
    expect(res.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(res.headers.get("X-RateLimit-Remaining")).toBeDefined();
  });
});
