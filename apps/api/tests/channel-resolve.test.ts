import { describe, it, expect } from "vitest";
import { createApp } from "../src/index.js";
import { authHeader } from "./helpers.js";

describe("GET /api/channels/resolve", () => {
  it("returns 400 when instagram_account_id is missing", async () => {
    const app = createApp();
    const res = await app.request("/api/channels/resolve", {
      headers: authHeader(),
    });
    expect(res.status).toBe(400);
  });

  it("returns 404 for unknown instagram_account_id (in-memory mode)", async () => {
    const app = createApp();
    const res = await app.request("/api/channels/resolve?instagram_account_id=unknown123", {
      headers: authHeader(),
    });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/dlq", () => {
  it("inserts a DLQ job and returns 201", async () => {
    const app = createApp();
    const res = await app.request("/api/dlq", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Key": "internal" },
      body: JSON.stringify({
        eventType: "unrouted_comment",
        payload: { commentId: "123", accountId: "unknown" },
        errorMessage: "No brand found for Instagram account: unknown",
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeTruthy();
    expect(body.event_type ?? body.eventType).toBe("unrouted_comment");
  });

  it("returns 400 when eventType is missing", async () => {
    const app = createApp();
    const res = await app.request("/api/dlq", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Key": "internal" },
      body: JSON.stringify({ payload: {} }),
    });
    expect(res.status).toBe(400);
  });
});
