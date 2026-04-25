const counters = new Map<string, { count: number; resetAt: number }>();
const HOURLY_CAP = 150;

export function checkRateLimit(brandId: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = counters.get(brandId);
  if (!entry || now > entry.resetAt) {
    counters.set(brandId, { count: 1, resetAt: now + 3600_000 });
    return { allowed: true, remaining: HOURLY_CAP - 1 };
  }
  if (entry.count >= HOURLY_CAP) {
    return { allowed: false, remaining: 0 };
  }
  entry.count++;
  return { allowed: true, remaining: HOURLY_CAP - entry.count };
}

export function resetRateLimits(): void {
  counters.clear();
}
