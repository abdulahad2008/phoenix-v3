import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../src/index.js";
import { budgets } from "../src/routes/cost-governance.js";
import { authHeader } from "./helpers.js";

describe("Cost Governance API", () => {
  beforeEach(() => {
    budgets.clear();
  });

  it("GET /api/cost/:brandId returns default budget for unknown brand", async () => {
    const app = createApp();
    const res = await app.request("/api/cost/brand-abc", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brandId).toBe("brand-abc");
    expect(body.dailyBudget).toBe(5.0);
    expect(body.dailySpent).toBe(0);
    expect(body.utilizationPct).toBe(0);
    expect(body.status).toBe("ok");
    expect(body.autoDowngrade).toBe(true);
  });

  it("POST /api/cost/:brandId/record increases dailySpent", async () => {
    const app = createApp();
    const res = await app.request("/api/cost/brand-abc/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 1.5 }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.recorded).toBe(true);
    expect(body.dailySpent).toBe(1.5);
    expect(body.exceeded).toBe(false);
  });

  it("POST record returns exceeded=true when over budget", async () => {
    const app = createApp();
    // Set a low budget first
    await app.request("/api/cost/brand-xyz/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ dailyBudget: 1.0 }),
    });
    const res = await app.request("/api/cost/brand-xyz/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 2.0 }),
    });
    const body = await res.json();
    expect(body.exceeded).toBe(true);
  });

  it("POST record returns shouldDowngrade=true when exceeded and autoDowngrade=true", async () => {
    const app = createApp();
    await app.request("/api/cost/brand-xyz/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ dailyBudget: 1.0, autoDowngrade: true }),
    });
    const res = await app.request("/api/cost/brand-xyz/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 2.0 }),
    });
    const body = await res.json();
    expect(body.shouldDowngrade).toBe(true);
  });

  it("PUT /api/cost/:brandId/budget updates daily budget and autoDowngrade", async () => {
    const app = createApp();
    const res = await app.request("/api/cost/brand-abc/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ dailyBudget: 10.0, autoDowngrade: false }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dailyBudget).toBe(10.0);
    expect(body.autoDowngrade).toBe(false);
  });

  it("POST /api/cost/:brandId/reset clears daily spent", async () => {
    const app = createApp();
    // Record some cost first
    await app.request("/api/cost/brand-abc/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 3.0 }),
    });
    const resetRes = await app.request("/api/cost/brand-abc/reset", {
      method: "POST",
      headers: authHeader(),
    });
    expect(resetRes.status).toBe(200);
    const resetBody = await resetRes.json();
    expect(resetBody.reset).toBe(true);
    expect(resetBody.brandId).toBe("brand-abc");

    // Verify daily spent is 0
    const getRes = await app.request("/api/cost/brand-abc", {
      headers: authHeader(),
    });
    const getBody = await getRes.json();
    expect(getBody.dailySpent).toBe(0);
  });

  it("GET /api/cost/overview returns all brands", async () => {
    const app = createApp();
    await app.request("/api/cost/brand-a/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 1.0 }),
    });
    await app.request("/api/cost/brand-b/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 2.0 }),
    });
    const res = await app.request("/api/cost/overview", {
      headers: authHeader(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brands.length).toBe(2);
    expect(body.totalDailySpent).toBe(3.0);
  });

  it("utilization percentage is calculated correctly", async () => {
    const app = createApp();
    await app.request("/api/cost/brand-abc/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ dailyBudget: 10.0 }),
    });
    await app.request("/api/cost/brand-abc/record", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader() },
      body: JSON.stringify({ costUsd: 8.0 }),
    });
    const res = await app.request("/api/cost/brand-abc", {
      headers: authHeader(),
    });
    const body = await res.json();
    expect(body.utilizationPct).toBe(80);
    expect(body.status).toBe("warning");
  });
});
