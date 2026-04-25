import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../src/index.js";
import { authHeader } from "./helpers.js";

// Each test gets a fresh app instance to avoid shared in-memory state.
// Note: conversations array is module-level, so we use unique brandIds to isolate.

describe("Conversations API", () => {
  it("GET /api/conversations returns empty list initially", async () => {
    const app = createApp();
    const res = await app.request("/api/conversations?brandId=brand-empty-test", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.conversations).toBeInstanceOf(Array);
    expect(body.total).toBeTypeOf("number");
  });

  it("POST /api/conversations creates a conversation", async () => {
    const app = createApp();
    const res = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-1", externalUserId: "user-1", channel: "instagram_dm" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeTruthy();
    expect(body.brandId).toBe("brand-1");
    expect(body.status).toBe("open");
    expect(body.ownerType).toBe("ai");
    expect(body.aiPaused).toBe(false);
  });

  it("GET /api/conversations/:id returns created conversation", async () => {
    const app = createApp();
    const createRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-2", externalUserId: "user-2" }),
    });
    const created = await createRes.json() as any;

    const res = await app.request(`/api/conversations/${created.id}`, {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(created.id);
    expect(body.brandId).toBe("brand-2");
  });

  it("GET /api/conversations/:id returns 404 for unknown id", async () => {
    const app = createApp();
    const res = await app.request("/api/conversations/nonexistent-id", {
      headers: authHeader(),
    });
    expect(res.status).toBe(404);
    const body = await res.json() as any;
    expect(body.error).toBe("Not found");
  });

  it("POST /api/conversations/:id/takeover sets human owner", async () => {
    const app = createApp();
    const createRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-3", externalUserId: "user-3" }),
    });
    const created = await createRes.json() as any;

    const res = await app.request(`/api/conversations/${created.id}/takeover`, {
      method: "POST",
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.ownerType).toBe("human");
    expect(body.aiPaused).toBe(true);
    expect(body.status).toBe("awaiting_human");
  });

  it("POST /api/conversations/:id/resume sets AI owner", async () => {
    const app = createApp();
    const createRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-4", externalUserId: "user-4" }),
    });
    const created = await createRes.json() as any;

    // Take over first
    await app.request(`/api/conversations/${created.id}/takeover`, {
      method: "POST",
      headers: authHeader(),
    });

    const res = await app.request(`/api/conversations/${created.id}/resume`, {
      method: "POST",
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.ownerType).toBe("ai");
    expect(body.aiPaused).toBe(false);
    expect(body.status).toBe("ai_active");
  });

  it("POST /api/conversations/:id/close sets closed status", async () => {
    const app = createApp();
    const createRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-5", externalUserId: "user-5" }),
    });
    const created = await createRes.json() as any;

    const res = await app.request(`/api/conversations/${created.id}/close`, {
      method: "POST",
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe("closed");
  });

  it("POST /api/conversations/:id/reply adds a message", async () => {
    const app = createApp();
    const createRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-6", externalUserId: "user-6" }),
    });
    const created = await createRes.json() as any;

    const res = await app.request(`/api/conversations/${created.id}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ content: "Hello from human!" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeTruthy();
    expect(body.senderType).toBe("human");
    expect(body.content).toBe("Hello from human!");
    expect(body.timestamp).toBeTruthy();
  });

  it("GET /api/conversations?brandId=X filters by brand", async () => {
    const app = createApp();
    // Create conversations for two different brands
    await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-filter-A", externalUserId: "u1" }),
    });
    await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-filter-A", externalUserId: "u2" }),
    });
    await app.request("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ brandId: "brand-filter-B", externalUserId: "u3" }),
    });

    const res = await app.request("/api/conversations?brandId=brand-filter-A", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.conversations.every((cv: any) => cv.brandId === "brand-filter-A")).toBe(true);
    expect(body.total).toBeGreaterThanOrEqual(2);
  });
});
