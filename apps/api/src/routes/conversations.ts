import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";
import { CreateConversationInput, ReplyInput } from "@phoenix/contracts";
import { emitSSE } from "./sse.js";

interface MemoryConversation {
  id: string
  brandId: string
  externalUserId: string
  channel: string
  status: string
  ownerType: string
  aiPaused: boolean
  messages: Array<{ id: string; senderType: string; content: string; timestamp: string }>
  createdAt: string
  updatedAt?: string
}

// In-memory fallback (for tests when POSTGRES_URL is not set)
const conversations: MemoryConversation[] = [];

export const conversationsRouter = new Hono();

// DB: SELECT * FROM conversations with optional brand_id and status filters
conversationsRouter.get("/api/conversations", async (c) => {
  if (isDbAvailable()) {
    let brandId = c.req.query("brandId") || null;
    const status = c.req.query("status") || null;
    if (brandId) {
      const resolved = await resolveBrandId(brandId);
      if (!resolved) return c.json({ conversations: [], total: 0 });
      brandId = resolved;
    }
    const result = await query(
      "SELECT * FROM conversations WHERE ($1::uuid IS NULL OR brand_id = $1) AND ($2::text IS NULL OR status = $2) ORDER BY updated_at DESC LIMIT 50",
      [brandId, status]
    );
    return c.json({ conversations: result.rows, total: result.rows.length });
  }
  // In-memory fallback
  let result = [...conversations];
  const brandId = c.req.query("brandId");
  const status = c.req.query("status");
  if (brandId) result = result.filter(cv => cv.brandId === brandId);
  if (status) result = result.filter(cv => cv.status === status);
  return c.json({ conversations: result, total: result.length });
});

// DB: SELECT * FROM conversations WHERE id = $1
conversationsRouter.get("/api/conversations/:id", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query("SELECT * FROM conversations WHERE id = $1", [id]);
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  return c.json(conv);
});

// DB: INSERT INTO conversations (brand_id, external_user_id, channel) VALUES (...) RETURNING *
conversationsRouter.post("/api/conversations", async (c) => {
  const raw = await c.req.json();
  const parsed = CreateConversationInput.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.map((i: { message: string }) => i.message).join(", ") }, 400);
  }
  const body = parsed.data;
  if (isDbAvailable()) {
    const brandUuid = await resolveBrandId(body.brandId);
    if (!brandUuid) return c.json({ error: "Brand not found" }, 404);

    // Check for existing open conversation
    const existing = await query(
      "SELECT * FROM conversations WHERE brand_id = $1 AND external_user_id = $2 AND channel = $3 AND status != 'closed' ORDER BY created_at DESC LIMIT 1",
      [brandUuid, body.externalUserId, body.channel]
    );
    if (existing.rows.length > 0) {
      // Update timestamp and return existing
      await query("UPDATE conversations SET updated_at = NOW() WHERE id = $1", [existing.rows[0].id]);
      return c.json(existing.rows[0], 200);
    }

    // Create new only if no open conversation exists
    const result = await query(
      "INSERT INTO conversations (brand_id, external_user_id, channel) VALUES ($1, $2, $3) RETURNING *",
      [brandUuid, body.externalUserId, body.channel]
    );
    return c.json(result.rows[0], 201);
  }
  // In-memory fallback — check for existing open conversation
  const existingConv = conversations.find(
    (cv) => cv.brandId === body.brandId && cv.externalUserId === body.externalUserId && cv.channel === body.channel && cv.status !== "closed"
  );
  if (existingConv) {
    existingConv.updatedAt = new Date().toISOString();
    return c.json(existingConv, 200);
  }
  // Create new only if no open conversation exists
  const conv = {
    id: crypto.randomUUID(),
    brandId: body.brandId,
    externalUserId: body.externalUserId,
    channel: body.channel,
    status: "open",
    ownerType: "ai",
    aiPaused: false,
    messages: [],
    createdAt: new Date().toISOString(),
  };
  conversations.push(conv);
  return c.json(conv, 201);
});

// DB: UPDATE conversations SET owner_type = 'human', ai_paused = true, status = 'awaiting_human' WHERE id = $1 RETURNING *
conversationsRouter.post("/api/conversations/:id/takeover", async (c) => {
  const id = c.req.param("id");
  let pausedUntil: string | null = null;
  let pauseReason: string | null = null;

  try {
    const body = await c.req.json();
    if (body.duration) {
      const durationMap: Record<string, number | null> = { '15m': 15, '30m': 30, '1h': 60, 'full_session': 480, 'until_reply': null };
      const minutes = durationMap[body.duration];
      if (minutes) {
        pausedUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      }
    }
    pauseReason = body.reason ?? null;
  } catch {
    // No body — that's fine for simple takeover
  }

  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET owner_type = 'human', ai_paused = true, status = 'awaiting_human', paused_until = $2, pause_reason = $3, updated_at = NOW() WHERE id = $1 RETURNING *",
      [id, pausedUntil, pauseReason]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    // Insert control transition message
    const resolvedReason = pauseReason ?? "Operator boshqaruvga oldi";
    await query(
      "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, 'system', $2)",
      [id, `🔄 AI → Operator | Sabab: ${resolvedReason}`]
    );
    emitSSE({
      type: "conversation_updated",
      data: { conversationId: id, status: "awaiting_human" },
    });
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  conv.ownerType = "human";
  conv.aiPaused = true;
  conv.status = "awaiting_human";
  emitSSE({
    type: "conversation_updated",
    data: { conversationId: id, status: "awaiting_human" },
  });
  return c.json(conv);
});

// POST /api/conversations/auto-resume — resume conversations with expired pause
conversationsRouter.post("/api/conversations/auto-resume", async (c) => {
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET owner_type = 'ai', ai_paused = false, status = 'ai_active', paused_until = NULL, pause_reason = NULL, updated_at = NOW() WHERE ai_paused = true AND paused_until IS NOT NULL AND paused_until < NOW() RETURNING id"
    );
    return c.json({ resumed: result.rows.length, ids: (result.rows as Array<{ id: string }>).map((r) => r.id) });
  }
  return c.json({ resumed: 0 });
});

// DB: UPDATE conversations SET owner_type = 'ai', ai_paused = false, status = 'ai_active' WHERE id = $1 RETURNING *
conversationsRouter.post("/api/conversations/:id/resume", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET owner_type = 'ai', ai_paused = false, status = 'ai_active', paused_until = NULL, pause_reason = NULL, updated_at = NOW() WHERE id = $1 RETURNING *",
      [id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    // Insert control transition message
    await query(
      "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, 'system', $2)",
      [id, `🔄 Operator → AI | AI boshqaruvni qayta oldi`]
    );
    emitSSE({
      type: "conversation_updated",
      data: { conversationId: id, status: "ai_active" },
    });
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  conv.ownerType = "ai";
  conv.aiPaused = false;
  conv.status = "ai_active";
  emitSSE({
    type: "conversation_updated",
    data: { conversationId: id, status: "ai_active" },
  });
  return c.json(conv);
});

// DB: UPDATE conversations SET status = 'closed' WHERE id = $1 RETURNING *
conversationsRouter.post("/api/conversations/:id/close", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET status = 'closed', updated_at = NOW() WHERE id = $1 RETURNING *",
      [id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    // Insert control transition message
    await query(
      "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, 'system', $2)",
      [id, `✅ Suhbat yopildi`]
    );
    emitSSE({
      type: "conversation_updated",
      data: { conversationId: id, status: "closed" },
    });
    return c.json(result.rows[0]);
  }
  // In-memory fallback
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  conv.status = "closed";
  emitSSE({
    type: "conversation_updated",
    data: { conversationId: id, status: "closed" },
  });
  return c.json(conv);
});

// POST /api/conversations/:id/tags/add — add a tag
conversationsRouter.post("/api/conversations/:id/tags/add", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const tag = String(body.tag ?? "").trim();
  if (!tag) return c.json({ error: "tag required" }, 400);
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET tags = array_append(tags, $1), updated_at = NOW() WHERE id = $2 AND NOT ($1 = ANY(tags)) RETURNING tags",
      [tag, id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json({ tags: result.rows[0].tags });
  }
  return c.json({ tags: [tag] });
});

// POST /api/conversations/:id/tags/remove — remove a tag
conversationsRouter.post("/api/conversations/:id/tags/remove", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const tag = String(body.tag ?? "").trim();
  if (!tag) return c.json({ error: "tag required" }, 400);
  if (isDbAvailable()) {
    const result = await query(
      "UPDATE conversations SET tags = array_remove(tags, $1), updated_at = NOW() WHERE id = $2 RETURNING tags",
      [tag, id]
    );
    if (result.rows.length === 0) return c.json({ error: "Not found" }, 404);
    return c.json({ tags: result.rows[0].tags });
  }
  return c.json({ tags: [] });
});

// GET /api/conversations/:id/export — export transcript as JSON
conversationsRouter.get("/api/conversations/:id/export", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const conv = await query("SELECT * FROM conversations WHERE id = $1", [id]);
    if (conv.rows.length === 0) return c.json({ error: "Not found" }, 404);
    const msgs = await query(
      "SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC",
      [id]
    );
    return c.json({
      conversation: conv.rows[0],
      messages: msgs.rows,
      exportedAt: new Date().toISOString(),
    });
  }
  const conv = conversations.find((cv) => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  return c.json({
    conversation: conv,
    messages: conv.messages || [],
    exportedAt: new Date().toISOString(),
  });
});

// POST /api/conversations/:id/feedback — log AI message feedback
conversationsRouter.post("/api/conversations/:id/feedback", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  if (!body.messageId || !body.rating) return c.json({ error: "messageId and rating required" }, 400);
  if (isDbAvailable()) {
    await query(
      "INSERT INTO traces (trace_id, brand_id, pipeline, step, quality_score, metadata) VALUES ($1, (SELECT brand_id FROM conversations WHERE id = $2), 'feedback', $3, $4, $5)",
      [body.messageId, id, body.rating, body.rating === 'positive' ? 100 : 0, JSON.stringify({ reasons: body.reasons ?? [], note: body.note ?? '' })]
    );
  }
  return c.json({ recorded: true }, 201);
});

// DB: SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at
conversationsRouter.get("/api/conversations/:id/messages", async (c) => {
  const id = c.req.param("id");
  if (isDbAvailable()) {
    const result = await query(
      "SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC LIMIT 100",
      [id]
    );
    return c.json({ messages: result.rows });
  }
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  return c.json({ messages: conv.messages || [] });
});

// PATCH /api/conversations/:id — update sales_stage and/or lead_score
conversationsRouter.patch("/api/conversations/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const updates: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  if (body.salesStage !== undefined) {
    updates.push(`sales_stage = $${idx++}`);
    values.push(body.salesStage);
  }
  if (body.leadScore !== undefined) {
    updates.push(`lead_score = $${idx++}`);
    values.push(body.leadScore);
  }
  if (updates.length === 0) {
    return c.json({ error: "No fields to update" }, 400);
  }
  updates.push(`updated_at = NOW()`);
  values.push(id);
  if (isDbAvailable()) {
    await query(
      `UPDATE conversations SET ${updates.join(", ")} WHERE id = $${idx}`,
      values,
    );
  }
  return c.json({ ok: true });
});

// DB: INSERT INTO messages (conversation_id, sender_type, content) VALUES (...) RETURNING *
conversationsRouter.post("/api/conversations/:id/reply", async (c) => {
  const id = c.req.param("id");
  const raw = await c.req.json();
  const parsed = ReplyInput.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.map((i: { message: string }) => i.message).join(", ") }, 400);
  }
  const body = parsed.data;
  if (isDbAvailable()) {
    const convResult = await query("SELECT id FROM conversations WHERE id = $1", [id]);
    if (convResult.rows.length === 0) return c.json({ error: "Not found" }, 404);
    const result = await query(
      "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, $2, $3) RETURNING *",
      [id, body.senderType, body.content]
    );

    // FIX(review): human replies must be sent to Instagram, not just stored in DB
    if (body.senderType === "human") {
      // Get conversation to determine channel and external user
      const conv = convResult.rows[0] ?? (await query("SELECT * FROM conversations WHERE id = $1", [id])).rows[0];
      if (conv) {
        const commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088";
        try {
          if (conv.channel === "instagram_dm" || conv.channel === "instagram_comments" || conv.channel === "story_mention") {
            // For DMs and story mentions: send via /dm/send
            if (conv.channel === "instagram_dm" || conv.channel === "story_mention") {
              await fetch(`${commsUrl}/dm/send`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ recipientId: conv.external_user_id, text: body.content }),
              });
            }
            // For comments: we need the original commentId to reply
            // Comments can't be replied to from the /reply endpoint — they use /publish
            // For now, DM delivery works; comment replies are logged only
          }
        } catch {
          // Non-fatal — message is saved to DB even if delivery fails
        }
      }
    }

    emitSSE({
      type: "message_created",
      data: { conversationId: id, senderType: body.senderType, messageId: result.rows[0].id },
    });
    return c.json(result.rows[0], 201);
  }
  // In-memory fallback
  const conv = conversations.find(cv => cv.id === id);
  if (!conv) return c.json({ error: "Not found" }, 404);
  const message = {
    id: crypto.randomUUID(),
    senderType: body.senderType,
    content: body.content,
    timestamp: new Date().toISOString(),
  };
  conv.messages = conv.messages || [];
  conv.messages.push(message);
  return c.json(message, 201);
});
