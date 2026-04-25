import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";
import { calcSentimentDeclining } from "../utils/attention.js";

export const attentionRouter = new Hono();

attentionRouter.get("/api/conversations/:id/attention", async (c) => {
  const id = c.req.param("id");
  if (!isDbAvailable()) return c.json({ attentionScore: 0, breakdown: {}, windowExpiresAt: null, hoursRemaining: 0 });

  const convResult = await query("SELECT * FROM conversations WHERE id = $1", [id]);
  if (convResult.rows.length === 0) return c.json({ error: "Not found" }, 404);
  const conv = convResult.rows[0];

  const msgResult = await query(
    "SELECT sender_type, content, created_at FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 10",
    [id]
  );
  const messages = msgResult.rows;

  let score = 0;
  const breakdown: Record<string, number> = {};

  // +0.3 if awaiting_human (AI quality issue)
  if (conv.status === "awaiting_human") {
    breakdown.aiQualityLow = 0.3;
    score += 0.3;
  }

  // +0.2 if 24h window < 2 hours
  const windowExpiry = new Date(conv.created_at).getTime() + 24 * 60 * 60 * 1000;
  const hoursRemaining = (windowExpiry - Date.now()) / (60 * 60 * 1000);
  if (hoursRemaining < 2 && hoursRemaining > 0) {
    breakdown.windowExpiring = 0.2;
    score += 0.2;
  }

  // +0.3 if customer requested human
  const humanKeywords = ["operator", "menejer", "odam", "inson", "human", "помощь"];
  type MessageRow = { sender_type: string; content: string };
  const lastCustomerMsg = (messages as MessageRow[]).find((m) => m.sender_type === "human");
  if (lastCustomerMsg && humanKeywords.some(k => lastCustomerMsg.content.toLowerCase().includes(k))) {
    breakdown.humanRequested = 0.3;
    score += 0.3;
  }

  // +0.1 if price negotiation
  const priceKeywords = ["narx", "qancha", "skidka", "chegirma", "arzon"];
  if (lastCustomerMsg && priceKeywords.some(k => lastCustomerMsg.content.toLowerCase().includes(k))) {
    breakdown.priceNegotiation = 0.1;
    score += 0.1;
  }

  // +0.15 max if sentiment is declining (from sentiment_trajectory column)
  const trajectory: number[] = conv.sentiment_trajectory ?? [];
  const sentimentPoints = calcSentimentDeclining(trajectory);
  if (sentimentPoints > 0) {
    // Normalize 0-15 point scale to 0-0.15 for the 0-1 attention score
    const sentimentWeight = sentimentPoints / 100;
    breakdown.sentimentDeclining = sentimentWeight;
    score += sentimentWeight;
  }

  // -0.2 if closed
  if (conv.status === "closed") {
    breakdown.resolvedBonus = -0.2;
    score -= 0.2;
  }

  score = Math.max(0, Math.min(1, score));

  return c.json({
    attentionScore: Math.round(score * 100) / 100,
    breakdown,
    windowExpiresAt: new Date(windowExpiry).toISOString(),
    hoursRemaining: Math.max(0, Math.round(hoursRemaining * 10) / 10),
  });
});
