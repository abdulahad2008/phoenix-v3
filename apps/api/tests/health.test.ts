import { describe, it, expect } from "vitest";
import { createApp } from "../src/index.js";
describe("GET /health", () => {
  it("returns 200 with status ok", async () => {
    const app = createApp();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("phoenix-api");
    expect(body.timestamp).toBeDefined();
  });
});
