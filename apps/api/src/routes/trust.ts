import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";

// In-memory fallback (for tests when POSTGRES_URL is not set)
const trustByBrand: Record<string, { level: number; approvedCount: number }> = {};

export const trustRouter = new Hono();

// DB: SELECT trust_level, approved_count FROM brands WHERE id = $1
trustRouter.get("/api/trust/:brandId", async (c) => {
  const rawBrandId = c.req.param("brandId");
  if (isDbAvailable()) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ error: "Brand not found" }, 404);
    const result = await query("SELECT trust_level, approved_count FROM brands WHERE id = $1", [brandId]);
    if (result.rows.length === 0) return c.json({ error: "Brand not found" }, 404);
    return c.json({ brandId, level: result.rows[0].trust_level, approvedCount: result.rows[0].approved_count });
  }
  // In-memory fallback
  const trust = trustByBrand[rawBrandId] ?? { level: 1, approvedCount: 0 };
  return c.json({ brandId: rawBrandId, ...trust });
});

// DB: UPDATE brands SET trust_level = $1, updated_at = NOW() WHERE id = $2 RETURNING trust_level, approved_count
trustRouter.put("/api/trust/:brandId/level", async (c) => {
  const rawBrandId = c.req.param("brandId");
  const body = await c.req.json();
  // FIX(review): no validation on trust level → enforce integer between 1-4
  const level = body.level;
  if (!Number.isInteger(level) || level < 1 || level > 4) {
    return c.json({ error: "level must be an integer between 1 and 4" }, 400);
  }
  if (isDbAvailable()) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ error: "Brand not found" }, 404);
    const result = await query(
      "UPDATE brands SET trust_level = $1, updated_at = NOW() WHERE id = $2 RETURNING trust_level, approved_count",
      [level, brandId]
    );
    if (result.rows.length === 0) return c.json({ error: "Brand not found" }, 404);
    return c.json({ brandId, level: result.rows[0].trust_level, approvedCount: result.rows[0].approved_count });
  }
  // In-memory fallback
  const current = trustByBrand[rawBrandId] ?? { level: 1, approvedCount: 0 };
  trustByBrand[rawBrandId] = { ...current, level };
  return c.json({ brandId: rawBrandId, ...trustByBrand[rawBrandId] });
});

// POST /api/trust/:brandId/approve — increment approved count, auto-level-up
const TRUST_THRESHOLDS = [0, 10, 25, 50]; // level 1→2 at 10, 2→3 at 25, 3→4 at 50

trustRouter.post("/api/trust/:brandId/approve", async (c) => {
  const rawBrandId = c.req.param("brandId");
  if (isDbAvailable()) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ error: "Brand not found" }, 404);
    const result = await query(
      "UPDATE brands SET approved_count = approved_count + 1, updated_at = NOW() WHERE id = $1 RETURNING trust_level, approved_count",
      [brandId]
    );
    if (result.rows.length === 0) return c.json({ error: "Brand not found" }, 404);
    let { trust_level, approved_count } = result.rows[0];

    // Auto level-up
    const nextThreshold = TRUST_THRESHOLDS[trust_level];
    if (nextThreshold && approved_count >= nextThreshold && trust_level < 4) {
      const levelUp = await query(
        "UPDATE brands SET trust_level = trust_level + 1, updated_at = NOW() WHERE id = $1 RETURNING trust_level",
        [brandId]
      );
      trust_level = levelUp.rows[0].trust_level;
    }

    return c.json({ brandId, level: trust_level, approvedCount: approved_count });
  }
  // In-memory fallback
  const current = trustByBrand[rawBrandId] ?? { level: 1, approvedCount: 0 };
  current.approvedCount++;
  trustByBrand[rawBrandId] = current;
  return c.json({ brandId: rawBrandId, ...current });
});
