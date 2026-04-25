import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

export const monitorRouter = new Hono();

// GET /api/monitor — aggregated real-time monitoring dashboard data
// Single endpoint for AI Monitor page — reduces frontend API calls
monitorRouter.get("/api/monitor", async (c) => {
  if (!isDbAvailable()) {
    return c.json({
      pipeline: { status: "degraded", reason: "database unavailable" },
      conversations: { active: 0, aiControlled: 0, humanControlled: 0, paused: 0 },
      sentiment: { avg: null, positive: 0, negative: 0, neutral: 0 },
      quality: { avgScore: null, guardApproval: null },
      proactiveQueue: { pending: 0, approved: 0, sent: 0 },
      cost: { todayUsd: 0, totalUsd: 0 },
      recentActivity: [],
      systemHealth: { api: true, db: false, redis: false },
    });
  }

  // Parallel DB queries for speed
  const [
    activeConvs,
    sentimentDist,
    qualityStats,
    queueStats,
    costStats,
    recentMessages,
    pipelineHealth,
  ] = await Promise.all([
    // Active conversations breakdown
    query(`SELECT
      COUNT(*) FILTER (WHERE status != 'closed') as active,
      COUNT(*) FILTER (WHERE owner_type = 'ai' AND status != 'closed') as ai_controlled,
      COUNT(*) FILTER (WHERE owner_type = 'human' AND status != 'closed') as human_controlled,
      COUNT(*) FILTER (WHERE ai_paused = true) as paused,
      COUNT(*) FILTER (WHERE status = 'awaiting_human') as awaiting_human
    FROM conversations`),

    // Sentiment distribution (last 24h)
    query(`SELECT
      AVG(sentiment) as avg,
      COUNT(*) FILTER (WHERE sentiment_label = 'positive') as positive,
      COUNT(*) FILTER (WHERE sentiment_label = 'negative') as negative,
      COUNT(*) FILTER (WHERE sentiment_label = 'neutral') as neutral
    FROM messages WHERE sentiment IS NOT NULL AND created_at >= NOW() - INTERVAL '24 hours'`),

    // Quality (last 24h)
    query(`SELECT
      AVG(quality_score) as avg_score,
      COUNT(*) FILTER (WHERE guard_approved = true) as guard_approved,
      COUNT(*) FILTER (WHERE guard_approved = false) as guard_rejected,
      COUNT(*) as total
    FROM traces WHERE created_at >= NOW() - INTERVAL '24 hours'`),

    // Proactive queue
    query(`SELECT
      COUNT(*) FILTER (WHERE status = 'pending') as pending,
      COUNT(*) FILTER (WHERE status = 'approved') as approved,
      COUNT(*) FILTER (WHERE status = 'sent') as sent,
      COUNT(*) FILTER (WHERE status = 'expired') as expired
    FROM queued_actions`),

    // Cost today
    query(`SELECT
      COALESCE(SUM(cost_usd), 0) as today_usd
    FROM traces WHERE created_at >= CURRENT_DATE`),

    // Recent activity (last 10 messages)
    query(`SELECT m.id, m.sender_type, m.content, m.sentiment, m.sentiment_label, m.created_at,
      c.external_user_id, c.channel
    FROM messages m JOIN conversations c ON m.conversation_id = c.id
    ORDER BY m.created_at DESC LIMIT 10`),

    // Pipeline health (any errors in last hour?)
    query(`SELECT
      COUNT(*) FILTER (WHERE error IS NOT NULL) as errors,
      COUNT(*) as total
    FROM traces WHERE created_at >= NOW() - INTERVAL '1 hour'`),
  ]);

  const convRow = activeConvs.rows[0] ?? {};
  const sentRow = sentimentDist.rows[0] ?? {};
  const qualRow = qualityStats.rows[0] ?? {};
  const qRow = queueStats.rows[0] ?? {};
  const healthRow = pipelineHealth.rows[0] ?? {};
  const totalTraces = Number(healthRow.total ?? 0);
  const errorCount = Number(healthRow.errors ?? 0);
  const guardTotal = Number(qualRow.total ?? 0);
  const guardApproved = Number(qualRow.guard_approved ?? 0);

  return c.json({
    pipeline: {
      status: errorCount > totalTraces * 0.1 ? "degraded" : "healthy",
      errorsLastHour: errorCount,
      totalLastHour: totalTraces,
      errorRate: totalTraces > 0 ? Number((errorCount / totalTraces * 100).toFixed(1)) : 0,
    },
    conversations: {
      active: Number(convRow.active ?? 0),
      aiControlled: Number(convRow.ai_controlled ?? 0),
      humanControlled: Number(convRow.human_controlled ?? 0),
      paused: Number(convRow.paused ?? 0),
      awaitingHuman: Number(convRow.awaiting_human ?? 0),
    },
    sentiment: {
      avg: sentRow.avg != null ? Number(Number(sentRow.avg).toFixed(3)) : null,
      positive: Number(sentRow.positive ?? 0),
      negative: Number(sentRow.negative ?? 0),
      neutral: Number(sentRow.neutral ?? 0),
    },
    quality: {
      avgScore: qualRow.avg_score != null ? Math.round(Number(qualRow.avg_score)) : null,
      guardApprovalRate: guardTotal > 0 ? Math.round(guardApproved / guardTotal * 100) : null,
      guardRejections: Number(qualRow.guard_rejected ?? 0),
    },
    proactiveQueue: {
      pending: Number(qRow.pending ?? 0),
      approved: Number(qRow.approved ?? 0),
      sent: Number(qRow.sent ?? 0),
      expired: Number(qRow.expired ?? 0),
    },
    cost: {
      todayUsd: Number(costStats.rows[0]?.today_usd ?? 0),
    },
    recentActivity: (recentMessages.rows as Array<{ id: string; sender_type: string; content: string | null; sentiment: number | string | null; sentiment_label: string | null; channel: string; created_at: string }>).map((r) => ({
      id: r.id,
      senderType: r.sender_type,
      content: r.content?.slice(0, 100), // Truncate for dashboard
      sentiment: r.sentiment != null ? Number(r.sentiment) : null,
      sentimentLabel: r.sentiment_label,
      channel: r.channel,
      createdAt: r.created_at,
    })),
    timestamp: new Date().toISOString(),
  });
});
