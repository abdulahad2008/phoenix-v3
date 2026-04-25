import { describe, it, expect } from "vitest";
import { createApp } from "../src/index.js";
import { authHeader } from "./helpers.js";
describe("GET /api/brands", () => {
  it("returns empty brands list", async () => {
    const app = createApp();
    const res = await app.request("/api/brands", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brands).toEqual([]);
    expect(body.total).toBe(0);
  });
});
