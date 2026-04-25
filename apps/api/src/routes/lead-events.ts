import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

const app = new Hono();

app.post("/", async (c) => {
  const body = await c.req.json();
  const { brandId, conversationId, igUserId, leadKey, eventType, stageFrom, stageTo, temperature, detail } = body;
  if (!brandId || !conversationId || !igUserId || !leadKey || !eventType) {
    return c.json({ error: "Missing required fields" }, 400);
  }
  if (!isDbAvailable()) {
    return c.json({ error: "Database not available" }, 503);
  }
  const result = await query(
    `INSERT INTO lead_events (brand_id, conversation_id, ig_user_id, lead_key, event_type, stage_from, stage_to, temperature, detail)
     VALUES ((SELECT id FROM brands WHERE slug = $1), $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, created_at`,
    [brandId, conversationId, igUserId, leadKey, eventType, stageFrom ?? null, stageTo ?? null, temperature ?? null, detail ? JSON.stringify(detail) : null],
  );
  return c.json({ id: result.rows[0].id, created_at: result.rows[0].created_at }, 201);
});

app.post("/:id/synced", async (c) => {
  const id = c.req.param("id");
  if (!isDbAvailable()) {
    return c.json({ error: "Database not available" }, 503);
  }
  await query("UPDATE lead_events SET synced_to_sheets = TRUE WHERE id = $1", [id]);
  return c.json({ ok: true });
});

app.get("/unsynced", async (c) => {
  if (!isDbAvailable()) {
    return c.json({ events: [], total: 0 });
  }
  const limit = Math.min(parseInt(c.req.query("limit") ?? "50"), 200);
  const result = await query(
    "SELECT * FROM lead_events WHERE NOT synced_to_sheets ORDER BY created_at ASC LIMIT $1",
    [limit],
  );
  return c.json({ events: result.rows, total: result.rows.length });
});

app.get("/", async (c) => {
  if (!isDbAvailable()) {
    return c.json({ events: [], total: 0 });
  }
  const brandId = c.req.query("brandId");
  const leadKey = c.req.query("leadKey");
  const limit = Math.min(parseInt(c.req.query("limit") ?? "50"), 200);
  let sql = "SELECT le.* FROM lead_events le";
  const params: unknown[] = [];
  const conditions: string[] = [];
  if (brandId) {
    params.push(brandId);
    conditions.push(`le.brand_id = (SELECT id FROM brands WHERE slug = $${params.length})`);
  }
  if (leadKey) {
    params.push(leadKey);
    conditions.push(`le.lead_key = $${params.length}`);
  }
  if (conditions.length > 0) {
    sql += " WHERE " + conditions.join(" AND ");
  }
  params.push(limit);
  sql += ` ORDER BY le.created_at DESC LIMIT $${params.length}`;
  const result = await query(sql, params);
  return c.json({ events: result.rows, total: result.rows.length });
});

export default app;
