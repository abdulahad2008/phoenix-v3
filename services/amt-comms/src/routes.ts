import { Hono } from "hono";
import { verifyWebhook, verifySignature } from "./instagram/webhook.js";
import { parseComment } from "./instagram/comment-parser.js";
import { checkRateLimit } from "./instagram/rate-limiter.js";
import { replyToComment } from "./instagram/publisher.js";
import { sendAlert, getTelegramConfig, type AlertMessage } from "./telegram/alert-bot.js";
import { handleBotMessage } from "./telegram/brand-bot.js";
import { parseDm } from "./instagram/dm-parser.js";
import { resolveByInstagramAccount } from "./instagram/brand-resolver.js";
import { resolveUsername } from "./instagram/username-resolver.js";
import { resolveAccessToken } from "./instagram/token-resolver.js";
import { SheetsClient } from "./sheets/client.js";

export const commsRouter = new Hono();

let _sheetsClient: SheetsClient | null = null;

function getSheetsClient(): SheetsClient | null {
  if (_sheetsClient) return _sheetsClient;
  const json = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT;
  if (!json) return null;
  _sheetsClient = new SheetsClient({ serviceAccountJson: json });
  return _sheetsClient;
}

commsRouter.get("/health", (c) => c.json({ status: "ok", service: "amt-comms" }));

// Webhook verification
commsRouter.get("/webhook/instagram", (c) => {
  const mode = c.req.query("hub.mode") ?? "";
  const token = c.req.query("hub.verify_token") ?? "";
  const challenge = c.req.query("hub.challenge") ?? "";
  const verifyToken = process.env.META_VERIFY_TOKEN ?? "phoenix-v2-verify";
  const result = verifyWebhook(mode, token, challenge, verifyToken);
  if (result) return c.text(result);
  return c.text("Forbidden", 403);
});

// Webhook receive — handles both comments and DMs
commsRouter.post("/webhook/instagram", async (c) => {
  const body = await c.req.text();
  // Signature verification
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("META_APP_SECRET must be set in production");
    }
    console.warn("[amt-comms] META_APP_SECRET not set — skipping signature verification (dev mode)");
  } else {
    const sig = c.req.header("x-hub-signature-256") ?? "";
    if (!verifySignature(body, sig, appSecret)) return c.text("Unauthorized", 401);
  }

  const payload = JSON.parse(body);

  // Extract Instagram Business Account ID
  const accountId = String(payload?.entry?.[0]?.id ?? "");
  if (!accountId) {
    console.error("[webhook] Missing entry[0].id in webhook payload");
    return c.json({ received: true, processed: false, reason: "no_account_id" });
  }

  // Detect DM vs Comment
  const dm = parseDm(payload);
  const comment = dm ? null : parseComment(payload);

  if (!dm && !comment) {
    return c.json({ received: true, processed: false });
  }

  // Skip self-messages (bot's own replies echoed back by Meta)
  if (dm && dm.userId === accountId) {
    return c.json({ received: true, processed: false, reason: "self_message" });
  }
  // Skip comments from the brand itself
  if (comment && comment.userId === accountId) {
    return c.json({ received: true, processed: false, reason: "self_comment" });
  }

  const userId = dm ? dm.userId : comment!.userId;
  const itemId = dm ? dm.messageId : comment!.commentId;

  // Dedup — skip if we've seen this message/comment ID recently
  const dedupKey = `dedup:${itemId}`;
  try {
    const { Redis } = await import("ioredis");
    const redisUrl = process.env.REDIS_URL ?? "redis://redis:6379";
    const r = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
    await r.connect();
    const exists = await r.set(dedupKey, "1", "EX", 3600, "NX");
    await r.quit();
    if (!exists) {
      return c.json({ received: true, processed: false, reason: "duplicate" });
    }
  } catch {
    // Redis unavailable — proceed without dedup
  }

  // Rate limit check
  const rateCheck = checkRateLimit(userId);
  if (!rateCheck.allowed) {
    return c.json({ received: true, processed: false, reason: "rate_limited" }, 429);
  }

  // Resolve brand
  const brandSlug = await resolveByInstagramAccount(accountId);

  if (!brandSlug) {
    const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
    const internalKey = process.env.SESSION_SECRET ?? "internal";
    const internalHeaders = { "Content-Type": "application/json", "X-Internal-Key": internalKey };
    const eventType = dm ? "unrouted_dm" : "unrouted_comment";
    const itemId = dm ? dm.messageId : comment!.commentId;

    try {
      await fetch(`${apiUrl}/api/dlq`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          eventType,
          payload: { itemId, accountId, userId, text: dm?.text ?? comment?.text },
          errorMessage: `No brand found for Instagram account: ${accountId}`,
        }),
      });
    } catch (err) {
      console.error("[webhook] Failed to insert DLQ:", err);
    }

    try {
      await fetch(`${apiUrl}/telegram/alert`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          message: `Noma'lum Instagram account'dan ${dm ? "DM" : "comment"} keldi: ${accountId}`,
          severity: "warning",
        }),
      });
    } catch {
      // Non-fatal
    }

    return c.json({ received: true, processed: true, queued: false, reason: "unrouted" });
  }

  // Enqueue to correct queue
  try {
    if (dm) {
      const { dmQueue } = await import("./index.js");
      const dmUsername = await resolveUsername(dm.userId);
      await dmQueue.add("dm", {
        messageId: dm.messageId,
        brandId: brandSlug,
        userId: dm.userId,
        username: dmUsername,
        text: dm.text,
        recipientId: dm.recipientId,
        timestamp: dm.timestamp,
      });
      return c.json({ received: true, processed: true, queued: true, channel: "dm" });
    } else {
      const { commentQueue } = await import("./index.js");
      await commentQueue.add("comment", {
        commentId: comment!.commentId,
        brandId: brandSlug,
        userId: comment!.userId,
        username: comment!.username,
        text: comment!.text,
        mediaId: comment!.mediaId,
      });
      return c.json({ received: true, processed: true, queued: true, channel: "comment" });
    }
  } catch (error) {
    console.error("[webhook] Failed to enqueue:", error);
    return c.json({ received: true, processed: true, queued: false });
  }
});

// POST /publish — send Instagram Graph API comment reply
commsRouter.post("/publish", async (c) => {
  let body: { commentId?: string; brandId?: string; replyText?: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  const { commentId, replyText, brandId } = body;
  if (!commentId || !replyText) {
    return c.json({ error: "commentId and replyText are required" }, 400);
  }

  const accessToken = await resolveAccessToken(brandId);
  if (!accessToken) {
    console.error("[amt-comms] No access token available (per-brand and global META_ACCESS_TOKEN both missing)");
    return c.json({ published: false, error: "missing_access_token" }, 502);
  }

  const result = await replyToComment({ commentId, replyText, accessToken });
  if (!result.published) {
    return c.json({ published: false }, 502);
  }
  return c.json({ published: true, replyId: result.replyId });
});

// POST /dm/send — send Instagram DM via Graph API
commsRouter.post("/dm/send", async (c) => {
  let body: { recipientId?: string; text?: string; brandId?: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  const { recipientId, text, brandId } = body;
  if (!recipientId || !text) {
    return c.json({ error: "recipientId and text are required" }, 400);
  }

  const accessToken = await resolveAccessToken(brandId);
  if (!accessToken) {
    console.error("[amt-comms] No access token available (per-brand and global META_ACCESS_TOKEN both missing)");
    return c.json({ sent: false, error: "missing_access_token" }, 502);
  }

  const { sendDm } = await import("./instagram/dm-sender.js");
  const result = await sendDm({ recipientId, text, accessToken });
  if (!result.sent) {
    return c.json({ sent: false }, 502);
  }
  return c.json({ sent: true, messageId: result.messageId });
});

// POST /telegram/alert — send alert to ops chat
commsRouter.post("/telegram/alert", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let alert: AlertMessage;
  try {
    alert = await c.req.json() as AlertMessage;
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  const config = getTelegramConfig();
  if (!config.botToken) return c.json({ sent: false, reason: "no_token" });
  const sent = await sendAlert(alert, config);
  return c.json({ sent });
});

// POST /telegram/bot — handle brand bot command
commsRouter.post("/telegram/bot", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { text?: string; brandId?: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  const { text, brandId } = body;
  const response = await handleBotMessage(text ?? "", brandId ?? "unknown");
  return c.json({ response });
});

// ─── Google Sheets Integration ────────────────────────────────────────────

// POST /sheets/create — create a new spreadsheet for a brand
commsRouter.post("/sheets/create", async (c) => {
  const client = getSheetsClient();
  if (!client) return c.json({ error: "GOOGLE_SHEETS_SERVICE_ACCOUNT not configured" }, 503);

  let body: { brandName?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.brandName) {
    return c.json({ error: "brandName is required" }, 400);
  }

  try {
    const spreadsheetId = await client.createSpreadsheet(body.brandName);
    return c.json({ spreadsheetId }, 201);
  } catch (error) {
    console.error("[sheets] Failed to create spreadsheet:", error);
    return c.json({ error: "Failed to create spreadsheet" }, 502);
  }
});

// POST /sheets/upsert-lead — upsert a lead row in the Leads tab
commsRouter.post("/sheets/upsert-lead", async (c) => {
  const client = getSheetsClient();
  if (!client) return c.json({ error: "GOOGLE_SHEETS_SERVICE_ACCOUNT not configured" }, 503);

  let body: { spreadsheetId?: string; lead?: any };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.spreadsheetId || !body.lead) {
    return c.json({ error: "spreadsheetId and lead are required" }, 400);
  }

  try {
    await client.upsertLead(body.spreadsheetId, body.lead);
    return c.json({ ok: true });
  } catch (error) {
    console.error("[sheets] Failed to upsert lead:", error);
    return c.json({ error: "Failed to upsert lead" }, 502);
  }
});

// POST /sheets/append-event — append an event row to the Events tab
commsRouter.post("/sheets/append-event", async (c) => {
  const client = getSheetsClient();
  if (!client) return c.json({ error: "GOOGLE_SHEETS_SERVICE_ACCOUNT not configured" }, 503);

  let body: { spreadsheetId?: string; event?: any };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.spreadsheetId || !body.event) {
    return c.json({ error: "spreadsheetId and event are required" }, 400);
  }

  try {
    await client.appendEvent(body.spreadsheetId, body.event);
    return c.json({ ok: true });
  } catch (error) {
    console.error("[sheets] Failed to append event:", error);
    return c.json({ error: "Failed to append event" }, 502);
  }
});
