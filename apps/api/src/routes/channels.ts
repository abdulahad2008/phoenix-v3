import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";

interface MemoryChannel {
  id: string
  brandId: string
  type: string
  name: string
  enabled: boolean
  config: Record<string, unknown>
  createdAt: string
}

// In-memory fallback (for tests when POSTGRES_URL is not set)
const channels: MemoryChannel[] = [];

export const channelsRouter = new Hono();

// DB: SELECT * FROM channels WHERE brand_id = $1
channelsRouter.get("/api/brands/:brandId/channels", async (c) => {
  const rawBrandId = c.req.param("brandId");
  if (isDbAvailable()) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ error: "Brand not found" }, 404);
    const result = await query("SELECT * FROM channels WHERE brand_id = $1", [brandId]);
    return c.json({ channels: result.rows, total: result.rows.length });
  }
  // In-memory fallback
  const result = channels.filter(ch => ch.brandId === rawBrandId);
  return c.json({ channels: result, total: result.length });
});

// DB: INSERT INTO channels (brand_id, channel_type, enabled, config) VALUES (...) RETURNING *
channelsRouter.post("/api/brands/:brandId/channels", async (c) => {
  const rawBrandId = c.req.param("brandId");
  const body = await c.req.json();
  if (isDbAvailable()) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ error: "Brand not found" }, 404);
    const result = await query(
      "INSERT INTO channels (brand_id, channel_type, enabled, config) VALUES ($1, $2, $3, $4) RETURNING *",
      [brandId, body.type ?? "instagram_dm", true, body.config ? JSON.stringify(body.config) : "{}"]
    );
    return c.json(result.rows[0], 201);
  }
  // In-memory fallback
  const channel = {
    id: crypto.randomUUID(),
    brandId: rawBrandId,
    type: body.type ?? "instagram_dm",
    name: body.name ?? "",
    enabled: true,
    config: body.config ?? {},
    createdAt: new Date().toISOString(),
  };
  channels.push(channel);
  return c.json(channel, 201);
});

// GET /api/channels/resolve?instagram_account_id=xxx — resolve Instagram account to brand slug
channelsRouter.get("/api/channels/resolve", async (c) => {
  const accountId = c.req.query("instagram_account_id");
  if (!accountId) return c.json({ error: "instagram_account_id query param required" }, 400);
  if (isDbAvailable()) {
    const result = await query(
      "SELECT b.slug FROM channels c JOIN brands b ON c.brand_id = b.id WHERE (c.config->>'instagram_account_id' = $1 OR c.config->>'instagram_business_account_id' = $1) AND c.enabled = true LIMIT 1",
      [accountId]
    );
    if (result.rows.length === 0) return c.json({ error: "No brand found for this account" }, 404);
    return c.json({ brandSlug: result.rows[0].slug });
  }
  // In-memory fallback: search channels array
  const ch = channels.find(
    (ch) => (ch.config?.instagram_account_id === accountId || ch.config?.instagram_business_account_id === accountId) && ch.enabled !== false
  );
  if (!ch) return c.json({ error: "No brand found for this account" }, 404);
  return c.json({ brandSlug: ch.brandId });
});

// POST /api/dlq — insert a dead-letter job (used by amt-comms for unroutable webhooks)
channelsRouter.post("/api/dlq", async (c) => {
  const body = await c.req.json();
  if (!body.eventType) return c.json({ error: "eventType required" }, 400);
  if (isDbAvailable()) {
    const result = await query(
      "INSERT INTO dlq_jobs (event_type, payload, error_type, error_message, status) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [body.eventType, JSON.stringify(body.payload ?? {}), body.errorType ?? "permanent", body.errorMessage ?? "", "human_review"]
    );
    return c.json(result.rows[0], 201);
  }
  // In-memory fallback
  const job = {
    id: crypto.randomUUID(),
    eventType: body.eventType,
    payload: body.payload ?? {},
    errorMessage: body.errorMessage ?? "",
    createdAt: new Date().toISOString(),
  };
  return c.json(job, 201);
});

// DB: UPDATE channels SET enabled = $1, config = $2, updated_at = NOW() WHERE id = $3 RETURNING *
channelsRouter.put("/api/channels/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  if (isDbAvailable()) {
    // FIX(review): mass-assignment spread allowed overwriting any field → allowlist only mutable fields
    const { enabled, config } = body;
    const result = await query(
      "UPDATE channels SET enabled = COALESCE($1, enabled), config = COALESCE($2, config), updated_at = NOW() WHERE id = $3 RETURNING *",
      [enabled ?? null, config ? JSON.stringify(config) : null, id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const idx = channels.findIndex(ch => ch.id === id);
  if (idx === -1) return c.json({ error: "Not found" }, 404);
  // FIX(review): mass-assignment spread allowed overwriting any field → allowlist only mutable fields
  const { enabled, config } = body;
  channels[idx] = { ...channels[idx], ...(enabled !== undefined && { enabled }), ...(config !== undefined && { config }), id };
  return c.json(channels[idx]);
});

// DB: UPDATE channels SET enabled = NOT enabled, updated_at = NOW() WHERE id = $1 RETURNING *
channelsRouter.post("/api/channels/:id/toggle", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE channels SET enabled = NOT enabled, updated_at = NOW() WHERE id = $1 RETURNING *",
      [id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const channel = channels.find(ch => ch.id === id);
  if (!channel) return c.json({ error: "Not found" }, 404);
  channel.enabled = !channel.enabled;
  return c.json(channel);
});
