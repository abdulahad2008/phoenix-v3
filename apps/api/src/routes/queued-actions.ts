import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";

export const queuedActionsRouter = new Hono();

// GET /api/queued-actions — list queued actions for a brand (brandId optional when status=approved)
queuedActionsRouter.get("/api/queued-actions", async (c) => {
  const rawBrandId = c.req.query("brandId");
  const status = c.req.query("status") || "pending";
  const limit = Math.min(Number(c.req.query("limit") || 50), 200);

  if (!rawBrandId && status !== "approved") {
    return c.json({ error: "brandId is required" }, 400);
  }

  if (!isDbAvailable()) return c.json({ actions: [], total: 0 });

  // When brandId is provided, resolve and filter by it
  if (rawBrandId) {
    const brandId = await resolveBrandId(rawBrandId);
    if (!brandId) return c.json({ actions: [], total: 0 });

    const result = await query(
      `SELECT qa.*, c.external_user_id, c.channel
       FROM queued_actions qa
       JOIN conversations c ON c.id = qa.conversation_id
       WHERE qa.brand_id = $1 AND qa.status = $2
       ORDER BY qa.confidence DESC, qa.created_at ASC
       LIMIT $3`,
      [brandId, status, limit]
    );

    return c.json({ actions: result.rows, total: result.rows.length });
  }

  // No brandId — fetch across all brands (status=approved only)
  const result = await query(
    `SELECT qa.*, c.external_user_id, c.channel
     FROM queued_actions qa
     JOIN conversations c ON c.id = qa.conversation_id
     WHERE qa.status = $1
     ORDER BY qa.confidence DESC, qa.created_at ASC
     LIMIT $2`,
    [status, limit]
  );

  return c.json({ actions: result.rows, total: result.rows.length });
});

// GET /api/queued-actions/stats — dashboard stats for a brand
queuedActionsRouter.get("/api/queued-actions/stats", async (c) => {
  const rawBrandId = c.req.query("brandId");
  if (!rawBrandId) return c.json({ error: "brandId is required" }, 400);

  if (!isDbAvailable()) {
    return c.json({ pending: 0, approved: 0, rejected: 0, sent: 0, expired: 0, total: 0 });
  }

  const brandId = await resolveBrandId(rawBrandId);
  if (!brandId) {
    return c.json({ pending: 0, approved: 0, rejected: 0, sent: 0, expired: 0, total: 0 });
  }

  const result = await query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'pending')  AS pending,
       COUNT(*) FILTER (WHERE status = 'approved') AS approved,
       COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
       COUNT(*) FILTER (WHERE status = 'sent')     AS sent,
       COUNT(*) FILTER (WHERE status = 'expired')  AS expired,
       COUNT(*)                                     AS total
     FROM queued_actions
     WHERE brand_id = $1`,
    [brandId]
  );

  const row = result.rows[0];
  return c.json({
    pending: Number(row.pending),
    approved: Number(row.approved),
    rejected: Number(row.rejected),
    sent: Number(row.sent),
    expired: Number(row.expired),
    total: Number(row.total),
  });
});

// POST /api/queued-actions — create a new queued action
queuedActionsRouter.post("/api/queued-actions", async (c) => {
  const body = await c.req.json();

  const { brandId: rawBrandId, conversationId, actionType, proposedMessage, reason, confidence, expectedOutcome, expiresAt } = body;

  if (!rawBrandId || !conversationId || !actionType || !proposedMessage) {
    return c.json({ error: "brandId, conversationId, actionType, and proposedMessage are required" }, 400);
  }

  if (!isDbAvailable()) return c.json({ error: "Database unavailable" }, 503);

  const brandId = await resolveBrandId(rawBrandId);
  if (!brandId) return c.json({ error: "Brand not found" }, 404);

  // Check conversation exists
  const conv = await query("SELECT id FROM conversations WHERE id = $1", [conversationId]);
  if (conv.rows.length === 0) return c.json({ error: "Conversation not found" }, 404);

  // Deduplicate: skip if same conversation + actionType already pending
  const existing = await query(
    "SELECT id FROM queued_actions WHERE conversation_id = $1 AND action_type = $2 AND status = 'pending' LIMIT 1",
    [conversationId, actionType]
  );
  if (existing.rows.length > 0) {
    return c.json({ error: "Duplicate: a pending action of this type already exists for this conversation", existing_id: existing.rows[0].id }, 409);
  }

  const result = await query(
    `INSERT INTO queued_actions (brand_id, conversation_id, action_type, proposed_message, reason, confidence, expected_outcome, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [brandId, conversationId, actionType, proposedMessage, reason ?? null, confidence ?? null, expectedOutcome ?? null, expiresAt ?? null]
  );

  return c.json(result.rows[0], 201);
});

// POST /api/queued-actions/expire — mark expired pending actions
// Called periodically by proactive-worker
queuedActionsRouter.post("/api/queued-actions/expire", async (c) => {
  if (!isDbAvailable()) return c.json({ expired: 0 });

  const result = await query(
    "UPDATE queued_actions SET status = 'expired' WHERE status = 'pending' AND expires_at < NOW() RETURNING id"
  );

  return c.json({ expired: result.rows.length, ids: (result.rows as Array<{ id: string }>).map((r) => r.id) });
});

// POST /api/queued-actions/:id/approve — approve an action
queuedActionsRouter.post("/api/queued-actions/:id/approve", async (c) => {
  const id = c.req.param("id");
  let reviewedBy: string | null = null;
  try {
    const body = await c.req.json();
    reviewedBy = body.reviewedBy ?? null;
  } catch {
    // No body is acceptable
  }

  if (!isDbAvailable()) return c.json({ error: "Database unavailable" }, 503);

  const result = await query(
    "UPDATE queued_actions SET status = 'approved', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'pending' RETURNING *",
    [id, reviewedBy]
  );
  if (result.rows.length === 0) return c.json({ error: "Not found or not pending" }, 404);
  return c.json(result.rows[0]);
});

// POST /api/queued-actions/:id/reject — reject an action
queuedActionsRouter.post("/api/queued-actions/:id/reject", async (c) => {
  const id = c.req.param("id");
  let reviewedBy: string | null = null;
  try {
    const body = await c.req.json();
    reviewedBy = body.reviewedBy ?? null;
  } catch {
    // No body is acceptable
  }

  if (!isDbAvailable()) return c.json({ error: "Database unavailable" }, 503);

  const result = await query(
    "UPDATE queued_actions SET status = 'rejected', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'pending' RETURNING *",
    [id, reviewedBy]
  );
  if (result.rows.length === 0) return c.json({ error: "Not found or not pending" }, 404);
  return c.json(result.rows[0]);
});

// POST /api/queued-actions/:id/sent — mark action as sent
queuedActionsRouter.post("/api/queued-actions/:id/sent", async (c) => {
  const id = c.req.param("id");

  if (!isDbAvailable()) return c.json({ error: "Database unavailable" }, 503);

  const result = await query(
    "UPDATE queued_actions SET status = 'sent', sent_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'approved' RETURNING *",
    [id]
  );
  if (result.rows.length === 0) return c.json({ error: "Not found or not approved" }, 404);
  return c.json(result.rows[0]);
});
