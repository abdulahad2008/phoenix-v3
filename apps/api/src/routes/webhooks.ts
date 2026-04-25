import { Hono } from "hono";
import { Queue } from "bullmq";
import { isDbAvailable, query } from "../db.js";

let dmQueue: Queue | null = null;
let commentQueue: Queue | null = null;

function getQueues() {
  if (!dmQueue) {
    const connection = { host: process.env.REDIS_HOST ?? "redis", port: 6379 };
    dmQueue = new Queue("dm-inbound", { connection });
    commentQueue = new Queue("comment-reply", { connection });
  }
  return { dmQueue: dmQueue!, commentQueue: commentQueue! };
}

export const webhooksRouter = new Hono();

// GET /api/webhooks/instagram — Meta verification challenge
webhooksRouter.get("/api/webhooks/instagram", (c) => {
  const mode = c.req.query("hub.mode");
  const token = c.req.query("hub.verify_token");
  const challenge = c.req.query("hub.challenge");

  const verifyToken = process.env.META_VERIFY_TOKEN;
  if (mode === "subscribe" && token === verifyToken) {
    return c.text(challenge ?? "", 200);
  }
  return c.json({ error: "Verification failed" }, 403);
});

// POST /api/webhooks/instagram — Receive Instagram events
webhooksRouter.post("/api/webhooks/instagram", async (c) => {
  const body = await c.req.json();

  if (body.object !== "instagram") {
    return c.json({ received: true });
  }

  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      const senderId = event.sender?.id;
      const recipientId = event.recipient?.id;

      if (!senderId || !recipientId) continue;

      // Determine event type
      let channel = "instagram_dm";
      let content = "";

      if (event.message?.text) {
        channel = "instagram_dm";
        content = event.message.text;
      } else if (event.story_mention) {
        channel = "story_mention";
        content = `[Story mention: ${event.story_mention.url ?? "no URL"}]`;
      } else if (event.message?.attachments) {
        channel = "instagram_dm";
        content = `[Attachment: ${event.message.attachments[0]?.type ?? "unknown"}]`;
      } else {
        continue;
      }

      // Resolve brand from recipient Instagram account ID
      if (!isDbAvailable()) continue;

      try {
        const brandResult = await query(
          `SELECT b.id as brand_id, b.slug FROM channels c
           JOIN brands b ON b.id = c.brand_id
           WHERE c.config->>'instagram_account_id' = $1 AND c.enabled = true
           LIMIT 1`,
          [recipientId]
        );

        if (brandResult.rows.length === 0) {
          // Unroutable — send to DLQ
          await query(
            "INSERT INTO dlq_jobs (payload, reason) VALUES ($1, $2)",
            [JSON.stringify(event), "no_brand_match"]
          );
          continue;
        }

        const { brand_id } = brandResult.rows[0];

        // Create or find conversation
        const convResult = await query(
          `INSERT INTO conversations (brand_id, external_user_id, channel, status, owner_type)
           VALUES ($1, $2, $3, 'ai_active', 'ai')
           ON CONFLICT (brand_id, external_user_id, channel)
             WHERE status != 'closed'
           DO UPDATE SET updated_at = NOW()
           RETURNING id`,
          [brand_id, senderId, channel]
        );

        const conversationId = convResult.rows[0]?.id;
        if (!conversationId) continue;

        // Insert message
        await query(
          "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, 'user', $2)",
          [conversationId, content]
        );

        // Enqueue for AI processing
        try {
          const { dmQueue: dq } = getQueues();
          await dq.add("process", {
            messageId: senderId,
            brandId: brand_id,
            userId: senderId,
            text: content,
            recipientId,
            channel,
            conversationId,
          });
        } catch (enqueueErr) {
          console.error("[webhook] Failed to enqueue DM job:", enqueueErr);
        }

      } catch (err) {
        console.error("[webhook] Error processing event:", err);
      }
    }

    // Handle comment events (entry.changes)
    for (const change of entry.changes ?? []) {
      if (change.field === "comments" && change.value) {
        const comment = change.value;
        const senderId = comment.from?.id;
        const recipientId = entry.id;
        const content = comment.text ?? "";

        if (!senderId || !isDbAvailable()) continue;

        try {
          const brandResult = await query(
            `SELECT b.id as brand_id FROM channels c
             JOIN brands b ON b.id = c.brand_id
             WHERE c.config->>'instagram_account_id' = $1 AND c.enabled = true
             LIMIT 1`,
            [recipientId]
          );

          if (brandResult.rows.length === 0) continue;
          const { brand_id } = brandResult.rows[0];

          const convResult = await query(
            `INSERT INTO conversations (brand_id, external_user_id, channel, status, owner_type)
             VALUES ($1, $2, 'instagram_comments', 'ai_active', 'ai')
             ON CONFLICT (brand_id, external_user_id, channel)
               WHERE status != 'closed'
             DO UPDATE SET updated_at = NOW()
             RETURNING id`,
            [brand_id, senderId]
          );

          const conversationId = convResult.rows[0]?.id;
          if (!conversationId) continue;

          await query(
            "INSERT INTO messages (conversation_id, sender_type, content) VALUES ($1, 'user', $2)",
            [conversationId, content]
          );

          // Enqueue for AI processing
          try {
            const { commentQueue: cq } = getQueues();
            await cq.add("process", {
              commentId: comment.id ?? senderId,
              brandId: brand_id,
              text: content,
              userId: senderId,
              conversationId,
            });
          } catch (enqueueErr) {
            console.error("[webhook] Failed to enqueue comment job:", enqueueErr);
          }
        } catch (err) {
          console.error("[webhook] Comment processing error:", err);
        }
      }
    }
  }

  return c.json({ received: true });
});
