import { Hono } from "hono";

interface BrandBudget {
  brandId: string;
  dailyBudget: number;
  dailySpent: number;
  weeklySpent: number;
  monthlySpent: number;
  lastReset: string;
  autoDowngrade: boolean; // true = downgrade to cheaper model when budget exceeded
}

const budgets = new Map<string, BrandBudget>();

export const costGovernanceRouter = new Hono();

// GET /api/cost/overview — all brands cost overview (must be before /:brandId)
costGovernanceRouter.get("/api/cost/overview", (c) => {
  const all = Array.from(budgets.values()).map(b => ({
    brandId: b.brandId,
    dailySpent: b.dailySpent,
    dailyBudget: b.dailyBudget,
    utilizationPct: b.dailyBudget > 0 ? Math.round((b.dailySpent / b.dailyBudget) * 100) : 0,
  }));
  const totalDaily = all.reduce((sum, b) => sum + b.dailySpent, 0);
  return c.json({ brands: all, totalDailySpent: totalDaily });
});

// GET /api/cost/:brandId — get brand budget status
costGovernanceRouter.get("/api/cost/:brandId", (c) => {
  const brandId = c.req.param("brandId");
  const budget = budgets.get(brandId) ?? createDefaultBudget(brandId);
  const utilizationPct = budget.dailyBudget > 0 ? (budget.dailySpent / budget.dailyBudget) * 100 : 0;
  return c.json({
    ...budget,
    utilizationPct: Math.round(utilizationPct),
    status: utilizationPct >= 100 ? "exceeded" : utilizationPct >= 80 ? "warning" : "ok",
  });
});

// POST /api/cost/:brandId/record — record a cost (called by pipeline after each response)
costGovernanceRouter.post("/api/cost/:brandId/record", async (c) => {
  const brandId = c.req.param("brandId");
  const { costUsd } = await c.req.json<{ costUsd: number }>();
  // FIX(review): no validation on costUsd → enforce positive finite number to prevent budget manipulation
  if (typeof costUsd !== "number" || !Number.isFinite(costUsd) || costUsd <= 0) {
    return c.json({ error: "costUsd must be a positive finite number" }, 400);
  }
  const budget = budgets.get(brandId) ?? createDefaultBudget(brandId);
  budget.dailySpent += costUsd;
  budget.weeklySpent += costUsd;
  budget.monthlySpent += costUsd;
  budgets.set(brandId, budget);

  const exceeded = budget.dailySpent >= budget.dailyBudget;
  return c.json({
    recorded: true,
    dailySpent: budget.dailySpent,
    dailyBudget: budget.dailyBudget,
    exceeded,
    shouldDowngrade: exceeded && budget.autoDowngrade,
  });
});

// PUT /api/cost/:brandId/budget — set daily budget
costGovernanceRouter.put("/api/cost/:brandId/budget", async (c) => {
  const brandId = c.req.param("brandId");
  const { dailyBudget, autoDowngrade } = await c.req.json<{ dailyBudget: number; autoDowngrade?: boolean }>();
  const budget = budgets.get(brandId) ?? createDefaultBudget(brandId);
  budget.dailyBudget = dailyBudget;
  if (autoDowngrade !== undefined) budget.autoDowngrade = autoDowngrade;
  budgets.set(brandId, budget);
  return c.json(budget);
});

// POST /api/cost/:brandId/reset — reset daily counters (called by cron)
costGovernanceRouter.post("/api/cost/:brandId/reset", (c) => {
  const brandId = c.req.param("brandId");
  const budget = budgets.get(brandId) ?? createDefaultBudget(brandId);
  budget.dailySpent = 0;
  budget.lastReset = new Date().toISOString();
  budgets.set(brandId, budget);
  return c.json({ reset: true, brandId });
});

function createDefaultBudget(brandId: string): BrandBudget {
  return { brandId, dailyBudget: 5.0, dailySpent: 0, weeklySpent: 0, monthlySpent: 0, lastReset: new Date().toISOString(), autoDowngrade: true };
}

// Export for test cleanup
export { budgets };
