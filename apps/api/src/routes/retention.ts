import { Hono } from "hono";

interface BrandActivity {
  brandId: string;
  firstActiveDate: string;
  dailyResponseCounts: Map<string, number>; // date string → count
}

const activities = new Map<string, BrandActivity>();

export const retentionRouter = new Hono();

// GET /api/retention/churn-signals — brands showing churn signals (must be before /:brandId)
retentionRouter.get("/api/retention/churn-signals", (c) => {
  const signals: Array<{ brandId: string; signal: string; severity: string }> = [];
  for (const [brandId, activity] of activities) {
    if (!wasActiveRecently(activity, 3)) {
      signals.push({ brandId, signal: "inactive_3_days", severity: "warning" });
    }
  }
  return c.json({ signals });
});

// POST /api/retention/:brandId/record — record daily activity
retentionRouter.post("/api/retention/:brandId/record", async (c) => {
  const brandId = c.req.param("brandId");
  const today = new Date().toISOString().slice(0, 10);
  let activity = activities.get(brandId);
  if (!activity) {
    activity = { brandId, firstActiveDate: today, dailyResponseCounts: new Map() };
    activities.set(brandId, activity);
  }
  const current = activity.dailyResponseCounts.get(today) ?? 0;
  activity.dailyResponseCounts.set(today, current + 1);
  return c.json({ recorded: true, date: today, count: current + 1 });
});

// GET /api/retention/:brandId — get retention metrics
retentionRouter.get("/api/retention/:brandId", (c) => {
  const brandId = c.req.param("brandId");
  const activity = activities.get(brandId);
  if (!activity) return c.json({ brandId, day7: null, day30: null, day90: null, totalDays: 0, activeDays: 0 });

  const totalDays = activity.dailyResponseCounts.size;
  const firstDate = new Date(activity.firstActiveDate);
  const now = new Date();
  const daysSinceStart = Math.floor((now.getTime() - firstDate.getTime()) / 86400000);

  return c.json({
    brandId,
    firstActiveDate: activity.firstActiveDate,
    daysSinceStart,
    totalActiveDays: totalDays,
    isActive: wasActiveRecently(activity, 1),
    day7Retained: daysSinceStart >= 7 ? wasActiveRecently(activity, 7) : null,
    day30Retained: daysSinceStart >= 30 ? wasActiveRecently(activity, 30) : null,
    day90Retained: daysSinceStart >= 90 ? wasActiveRecently(activity, 90) : null,
  });
});

function wasActiveRecently(activity: BrandActivity, days: number): boolean {
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    if (activity.dailyResponseCounts.has(date)) return true;
  }
  return false;
}

// Export for test cleanup
export { activities };
