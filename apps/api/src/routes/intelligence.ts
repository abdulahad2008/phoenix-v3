import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";
import { emitSSE } from "./sse.js";

export const intelligenceRouter = new Hono();

// POST /api/intelligence/message — store sentiment for a customer message
// Called by pipeline after classify step
intelligenceRouter.post("/api/intelligence/message", async (c) => {
  const body = await c.req.json();
  if (!body.brandId || body.sentiment === undefined) {
    return c.json({ error: "brandId and sentiment required" }, 400);
  }

  if (!isDbAvailable()) return c.json({ stored: false });

  const brandUuid = await resolveBrandId(body.brandId);
  if (!brandUuid) return c.json({ error: "Brand not found" }, 404);

  // Find the conversation for this user
  if (body.userId) {
    const conv = await query(
      "SELECT id FROM conversations WHERE brand_id = $1 AND external_user_id = $2 AND status != 'closed' ORDER BY updated_at DESC LIMIT 1",
      [brandUuid, body.userId],
    );
    if (conv.rows.length > 0) {
      const convId = conv.rows[0].id;

      // Update latest non-AI message with sentiment
      await query(
        `UPDATE messages SET sentiment = $1, sentiment_label = $2
         WHERE id = (
           SELECT id FROM messages
           WHERE conversation_id = $3 AND sender_type != 'ai'
           ORDER BY created_at DESC LIMIT 1
         )`,
        [body.sentiment, body.sentimentLabel ?? "neutral", convId],
      );

      // Recalculate conversation aggregates
      const avgResult = await query(
        "SELECT AVG(sentiment) as avg_sentiment FROM messages WHERE conversation_id = $1 AND sentiment IS NOT NULL",
        [convId],
      );
      const avg = avgResult.rows[0]?.avg_sentiment != null
        ? Number(Number(avgResult.rows[0].avg_sentiment).toFixed(3))
        : 0;

      await query(
        `UPDATE conversations
         SET sentiment_avg = $1,
             purchase_intent = $2,
             sentiment_trajectory = array_append(
               COALESCE(sentiment_trajectory, '{}'),
               $3::numeric(4,3)
             ),
             updated_at = NOW()
         WHERE id = $4`,
        [avg, body.purchaseIntent ?? 0, body.sentiment, convId],
      );

      emitSSE({
        type: "pipeline_completed",
        data: { conversationId: convId, sentiment: body.sentiment, purchaseIntent: body.purchaseIntent },
      });
    }
  }

  return c.json({ stored: true });
});
