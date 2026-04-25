import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../src/index.js";
import { activities } from "../src/routes/retention.js";
import { authHeader } from "./helpers.js";

describe("Retention Analytics API", () => {
  beforeEach(() => {
    activities.clear();
  });

  it("POST /api/retention/:brandId/record creates activity entry", async () => {
    const app = createApp();
    const res = await app.request("/api/retention/brand-abc/record", {
      method: "POST",
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.recorded).toBe(true);
    expect(body.count).toBe(1);
    expect(body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("POST /api/retention/:brandId/record increments daily count on subsequent calls", async () => {
    const app = createApp();
    await app.request("/api/retention/brand-abc/record", {
      method: "POST",
      headers: authHeader(),
    });
    const res = await app.request("/api/retention/brand-abc/record", {
      method: "POST",
      headers: authHeader(),
    });
    const body = await res.json();
    expect(body.count).toBe(2);
  });

  it("GET /api/retention/:brandId returns metrics for known brand", async () => {
    const app = createApp();
    await app.request("/api/retention/brand-abc/record", {
      method: "POST",
      headers: authHeader(),
    });
    const res = await app.request("/api/retention/brand-abc", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brandId).toBe("brand-abc");
    expect(body.totalActiveDays).toBe(1);
    expect(body.isActive).toBe(true);
    expect(body.firstActiveDate).toBeDefined();
  });

  it("GET /api/retention/:brandId returns null fields for unknown brand", async () => {
    const app = createApp();
    const res = await app.request("/api/retention/unknown-brand", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brandId).toBe("unknown-brand");
    expect(body.day7).toBeNull();
    expect(body.day30).toBeNull();
    expect(body.day90).toBeNull();
    expect(body.totalDays).toBe(0);
    expect(body.activeDays).toBe(0);
  });

  it("GET /api/retention/:brandId returns null for day7Retained if brand < 7 days old", async () => {
    const app = createApp();
    await app.request("/api/retention/brand-new/record", {
      method: "POST",
      headers: authHeader(),
    });
    const res = await app.request("/api/retention/brand-new", {
      headers: authHeader(),
    });
    const body = await res.json();
    // Brand was just created today, daysSinceStart = 0 < 7
    expect(body.day7Retained).toBeNull();
    expect(body.day30Retained).toBeNull();
    expect(body.day90Retained).toBeNull();
  });

  it("GET /api/retention/churn-signals returns empty when all brands active today", async () => {
    const app = createApp();
    await app.request("/api/retention/brand-active/record", {
      method: "POST",
      headers: authHeader(),
    });
    const res = await app.request("/api/retention/churn-signals", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.signals).toHaveLength(0);
  });

  it("Brand with no recent activity shows as churn signal", async () => {
    const app = createApp();
    // Directly inject a stale activity entry (last active 5 days ago)
    const staleDate = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
    activities.set("brand-stale", {
      brandId: "brand-stale",
      firstActiveDate: staleDate,
      dailyResponseCounts: new Map([[staleDate, 3]]),
    });
    const res = await app.request("/api/retention/churn-signals", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.signals.length).toBeGreaterThan(0);
    const staleSignal = body.signals.find((s: any) => s.brandId === "brand-stale");
    expect(staleSignal).toBeDefined();
    expect(staleSignal.signal).toBe("inactive_3_days");
    expect(staleSignal.severity).toBe("warning");
  });
});
