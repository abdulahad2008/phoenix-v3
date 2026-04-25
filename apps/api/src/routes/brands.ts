import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

interface MemoryBrand {
  id: string
  slug: string
  name: string | null
  config: Record<string, unknown>
  trust_level: number
  approved_count: number
  status: string
  daily_budget: number
  created_at: string
  updated_at: string
}

// In-memory fallback (for tests when POSTGRES_URL is not set)
const memoryBrands: MemoryBrand[] = [];

export const brandsRouter = new Hono();

// DB: SELECT * FROM brands ORDER BY created_at DESC (optionally filtered by status)
brandsRouter.get("/api/brands", async (c) => {
  if (isDbAvailable()) {
    const status = c.req.query("status");
    if (status) {
      const result = await query("SELECT * FROM brands WHERE status = $1 ORDER BY created_at DESC", [status]);
      return c.json({ brands: result.rows, total: result.rows.length });
    }
    const result = await query("SELECT * FROM brands ORDER BY created_at DESC");
    return c.json({ brands: result.rows, total: result.rows.length });
  }
  // In-memory fallback
  let result = [...memoryBrands];
  const status = c.req.query("status");
  if (status) result = result.filter(b => b.status === status);
  return c.json({ brands: result, total: result.length });
});

// DB: SELECT * FROM brands WHERE id = $1
brandsRouter.get("/api/brands/:id", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query("SELECT * FROM brands WHERE id = $1", [id]);
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const brand = memoryBrands.find(b => b.id === id);
  if (!brand) return c.json({ error: "Not found" }, 404);
  return c.json(brand);
});

// DB: INSERT INTO brands (slug, name, config, trust_level, daily_budget) VALUES (...) RETURNING *
brandsRouter.post("/api/brands", async (c) => {
  const body = await c.req.json();
  if (isDbAvailable()) {
    const result = await query(
      "INSERT INTO brands (slug, name, config, trust_level, daily_budget) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [body.slug, body.name ?? null, body.config ? JSON.stringify(body.config) : "{}", body.trust_level ?? 1, body.daily_budget ?? 5.0]
    );
    return c.json(result.rows[0], 201);
  }
  // In-memory fallback
  const brand = {
    id: crypto.randomUUID(),
    slug: body.slug,
    name: body.name ?? null,
    config: body.config ?? {},
    trust_level: body.trust_level ?? 1,
    approved_count: 0,
    status: "active",
    daily_budget: body.daily_budget ?? 5.0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  memoryBrands.unshift(brand);
  return c.json(brand, 201);
});

// POST /api/brands/:slug/initialize — set up brand config and channels
brandsRouter.post("/api/brands/:slug/initialize", async (c) => {
  const slug = c.req.param("slug");
  const body = await c.req.json();

  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  // Verify brand exists
  const brand = await query("SELECT * FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const brandId = brand.rows[0].id;

  // Build config from body with sensible defaults
  const config = {
    channels: {
      instagram_comments: { enabled: body.instagramComments ?? true },
      instagram_dm: { enabled: body.instagramDm ?? true },
    },
    llm: {
      model: body.model ?? "anthropic/claude-sonnet-4",
      max_cost_per_response: body.maxCostPerResponse ?? 0.02,
      daily_budget: body.dailyBudget ?? 5.0,
    },
    trust: {
      current_level: 1, // Always start at L1 (full review)
      auto_escalate_on: ["toxic", "complaint", "pii_detected"],
    },
    disclosure: {
      ai_disclosure_enabled: true, // Required for compliance
      dm_first_message: body.dmDisclosure ?? `Salom! Men ${body.name ?? slug} AI yordamchisiman. Sizga qanday yordam beray? (AI javoblarni to'xtatish uchun STOP yozing)`,
      opt_out_keyword: "STOP",
    },
    sales: {
      enabled: body.salesEnabled ?? false,
      max_sales_messages: body.maxSalesMessages ?? 3,
    },
    theme: {
      primary: body.primaryColor ?? "59 130 246",
      secondary: body.secondaryColor ?? "99 102 241",
      accent: body.accentColor ?? "34 197 94",
    },
  };

  // Update brand config in DB
  await query(
    "UPDATE brands SET config = $1, name = COALESCE($2, name), updated_at = NOW() WHERE id = $3",
    [JSON.stringify(config), body.name, brandId],
  );

  // Create default channels
  for (const [channelType, settings] of Object.entries(config.channels) as Array<[string, { enabled: boolean }]>) {
    await query(
      `INSERT INTO channels (brand_id, channel_type, enabled, config)
       VALUES ($1, $2, $3, '{}')
       ON CONFLICT (brand_id, channel_type) DO UPDATE SET enabled = $3, updated_at = NOW()`,
      [brandId, channelType, settings.enabled],
    );
  }

  return c.json({ initialized: true, slug, config });
});

// GET /api/brands/:slug/status — check brand readiness for go-live
brandsRouter.get("/api/brands/:slug/status", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT * FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const brandId = brand.rows[0].id;
  const config = brand.rows[0].config ?? {};

  const checks = {
    hasConfig: Object.keys(config).length > 0,
    aiDisclosureEnabled: config.disclosure?.ai_disclosure_enabled === true,
    hasChannels: false,
    hasProducts: false,
    trustLevel: brand.rows[0].trust_level,
  };

  // Check channels
  const channels = await query("SELECT COUNT(*) as count FROM channels WHERE brand_id = $1 AND enabled = true", [brandId]);
  checks.hasChannels = Number(channels.rows[0]?.count ?? 0) > 0;

  // Check products
  const products = await query("SELECT COUNT(*) as count FROM products WHERE brand_id = $1", [brandId]);
  checks.hasProducts = Number(products.rows[0]?.count ?? 0) > 0;

  const ready = checks.hasConfig && checks.aiDisclosureEnabled && checks.hasChannels;

  return c.json({ slug, ready, checks });
});

// PATCH /api/brands/:slug — update brand fields
brandsRouter.patch("/api/brands/:slug", async (c) => {
  const slug = c.req.param("slug");
  const body = await c.req.json();
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT * FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  // Merge config updates
  const existingConfig = brand.rows[0].config ?? {};
  const newConfig = body.config ? { ...existingConfig, ...body.config } : existingConfig;

  await query(
    "UPDATE brands SET name = COALESCE($1, name), config = $2, daily_budget = COALESCE($3, daily_budget), updated_at = NOW() WHERE slug = $4",
    [body.name, JSON.stringify(newConfig), body.dailyBudget, slug],
  );

  const updated = await query("SELECT * FROM brands WHERE slug = $1", [slug]);
  return c.json(updated.rows[0]);
});

// DELETE /api/brands/:slug — delete brand and all related data
brandsRouter.delete("/api/brands/:slug", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT id FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const brandId = brand.rows[0].id;

  // Delete related data (channels, conversations, messages, products, etc.)
  await query("DELETE FROM channels WHERE brand_id = $1", [brandId]);
  await query("DELETE FROM products WHERE brand_id = $1", [brandId]);
  try { await query("DELETE FROM brand_profile_versions WHERE brand_id = $1", [brandId]); } catch {}
  try { await query("DELETE FROM queued_actions WHERE brand_id = $1", [brandId]); } catch {}
  try { await query("DELETE FROM lead_events WHERE brand_id = $1", [brandId]); } catch {}

  // Delete conversations and their messages
  const convs = await query("SELECT id FROM conversations WHERE brand_id = $1", [brandId]);
  for (const conv of convs.rows as Array<{ id: string }>) {
    await query("DELETE FROM messages WHERE conversation_id = $1", [conv.id]);
  }
  await query("DELETE FROM conversations WHERE brand_id = $1", [brandId]);

  // Delete the brand itself
  await query("DELETE FROM brands WHERE id = $1", [brandId]);

  return c.json({ deleted: true, slug });
});
