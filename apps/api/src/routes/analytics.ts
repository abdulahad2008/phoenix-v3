import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";

export const analyticsRouter = new Hono();

// GET /api/analytics/overview — real DB queries
analyticsRouter.get("/api/analytics/overview", async (c) => {
  if (isDbAvailable()) {
    const total = await query("SELECT COUNT(*) as count FROM conversations");
    const open = await query("SELECT COUNT(*) as count FROM conversations WHERE status != 'closed'");
    const closed = await query("SELECT COUNT(*) as count FROM conversations WHERE status = 'closed'");
    const aiHandled = await query("SELECT COUNT(*) as count FROM conversations WHERE owner_type = 'ai'");
    const totalCount = Number(total.rows[0]?.count ?? 0);
    return c.json({
      totalConversations: totalCount,
      openConversations: Number(open.rows[0]?.count ?? 0),
      closedConversations: Number(closed.rows[0]?.count ?? 0),
      aiHandledPct: totalCount > 0 ? Math.round((Number(aiHandled.rows[0]?.count ?? 0) / totalCount) * 100) : 0,
      humanTakeoverCount: 0,
      period: "all_time",
    });
  }
  return c.json({ totalConversations: 0, openConversations: 0, closedConversations: 0, aiHandledPct: 0, humanTakeoverCount: 0, period: "all_time" });
});

// GET /api/analytics/quality — real DB queries where possible
analyticsRouter.get("/api/analytics/quality", async (c) => {
  if (isDbAvailable()) {
    const avgQuality = await query("SELECT AVG(quality_score) as avg_score, COUNT(quality_score) as scored_count FROM traces WHERE quality_score IS NOT NULL");
    const guardStats = await query("SELECT COUNT(*) as total, COUNT(CASE WHEN guard_approved = true THEN 1 END) as approved, COUNT(CASE WHEN guard_approved = false THEN 1 END) as rejected FROM traces WHERE guard_approved IS NOT NULL");
    const totalTraces = Number(guardStats.rows[0]?.total ?? 0);
    const approvedCount = Number(guardStats.rows[0]?.approved ?? 0);
    return c.json({
      avgQualityScore: avgQuality.rows[0]?.avg_score !== null ? Math.round(Number(avgQuality.rows[0].avg_score)) : null,
      scoredResponses: Number(avgQuality.rows[0]?.scored_count ?? 0),
      guardApprovalRate: totalTraces > 0 ? Math.round((approvedCount / totalTraces) * 100) : null,
      guardRejections: Number(guardStats.rows[0]?.rejected ?? 0),
      period: "all_time",
    });
  }
  return c.json({ avgQualityScore: null, scoredResponses: 0, guardApprovalRate: null, guardRejections: 0, period: "all_time" });
});

// POST /api/traces — record a pipeline trace (cost, latency, tokens)
analyticsRouter.post("/api/traces", async (c) => {
  const body = await c.req.json();
  if (isDbAvailable()) {
    // Resolve brand slug to UUID (brand_id column is UUID with FK)
    const brandUuid = body.brandId ? await resolveBrandId(body.brandId) : null;
    if (!brandUuid) {
      return c.json({ recorded: false, error: "unknown brand" }, 400);
    }
    await query(
      `INSERT INTO traces (trace_id, brand_id, pipeline, step, model, input_tokens, output_tokens, cost_usd, latency_ms, quality_score, guard_approved)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        body.traceId ?? crypto.randomUUID(),
        brandUuid,
        body.pipeline ?? "comment-reply",
        body.step ?? "compose",
        body.model ?? null,
        body.inputTokens ?? 0,
        body.outputTokens ?? 0,
        body.costUsd ?? 0,
        body.latencyMs ?? 0,
        body.qualityScore ?? null,
        body.guardApproved ?? null,
      ]
    );
    return c.json({ recorded: true }, 201);
  }
  return c.json({ recorded: true }, 201);
});

// GET /api/analytics/cost — real cost data from traces
analyticsRouter.get("/api/analytics/cost", async (c) => {
  if (isDbAvailable()) {
    const today = await query(
      "SELECT COALESCE(SUM(cost_usd), 0) as total, COALESCE(SUM(input_tokens), 0) as input_tokens, COALESCE(SUM(output_tokens), 0) as output_tokens FROM traces WHERE created_at >= CURRENT_DATE"
    );
    const total = await query(
      "SELECT COALESCE(SUM(cost_usd), 0) as total, COUNT(*) as trace_count FROM traces"
    );
    const byModel = await query(
      "SELECT model, COALESCE(SUM(cost_usd), 0) as cost, COUNT(*) as count FROM traces WHERE model IS NOT NULL GROUP BY model ORDER BY cost DESC"
    );
    return c.json({
      today: {
        costUsd: Number(today.rows[0]?.total ?? 0),
        inputTokens: Number(today.rows[0]?.input_tokens ?? 0),
        outputTokens: Number(today.rows[0]?.output_tokens ?? 0),
      },
      total: {
        costUsd: Number(total.rows[0]?.total ?? 0),
        traceCount: Number(total.rows[0]?.trace_count ?? 0),
      },
      byModel: (byModel.rows as Array<{ model: string; cost: string | number; count: string | number }>).map((r) => ({ model: r.model, costUsd: Number(r.cost), count: Number(r.count) })),
    });
  }
  return c.json({ today: { costUsd: 0, inputTokens: 0, outputTokens: 0 }, total: { costUsd: 0, traceCount: 0 }, byModel: [] });
});

// POST /api/cleanup — delete conversations older than retention period
analyticsRouter.post("/api/cleanup", async (c) => {
  if (isDbAvailable()) {
    // Delete messages for old conversations first (FK constraint)
    const msgResult = await query(
      "DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE created_at < NOW() - INTERVAL '90 days')"
    );
    // Delete old conversations
    const convResult = await query(
      "DELETE FROM conversations WHERE created_at < NOW() - INTERVAL '90 days'"
    );
    // Delete old traces
    const traceResult = await query(
      "DELETE FROM traces WHERE created_at < NOW() - INTERVAL '90 days'"
    );
    // Delete old DLQ jobs
    const dlqResult = await query(
      "DELETE FROM dlq_jobs WHERE created_at < NOW() - INTERVAL '90 days'"
    );
    return c.json({
      cleaned: true,
      deleted: {
        messages: msgResult.rowCount ?? 0,
        conversations: convResult.rowCount ?? 0,
        traces: traceResult.rowCount ?? 0,
        dlqJobs: dlqResult.rowCount ?? 0,
      },
    });
  }
  return c.json({ cleaned: false, reason: "no_db" });
});

// GET /api/analytics/sentiment — sentiment distribution, avg, and high-intent leads
analyticsRouter.get("/api/analytics/sentiment", async (c) => {
  if (!isDbAvailable()) {
    return c.json({
      distribution: { positive: 0, neutral: 0, negative: 0 },
      avgSentiment: null,
      highIntentLeads: 0,
      totalScored: 0,
    });
  }

  const distribution = await query(
    "SELECT sentiment_label, COUNT(*) as count FROM messages WHERE sentiment_label IS NOT NULL GROUP BY sentiment_label"
  );
  const avgSentiment = await query(
    "SELECT AVG(sentiment) as avg, COUNT(*) as count FROM messages WHERE sentiment IS NOT NULL"
  );
  const highIntent = await query(
    "SELECT COUNT(*) as count FROM conversations WHERE purchase_intent > 0.5 AND status != 'closed'"
  );

  const dist: Record<string, number> = { positive: 0, neutral: 0, negative: 0 };
  for (const row of distribution.rows as Array<{ sentiment_label: string; count: string }>) {
    if (row.sentiment_label) dist[row.sentiment_label] = Number(row.count);
  }

  return c.json({
    distribution: dist,
    avgSentiment: avgSentiment.rows[0]?.avg != null
      ? Number(Number(avgSentiment.rows[0].avg).toFixed(3))
      : null,
    highIntentLeads: Number(highIntent.rows[0]?.count ?? 0),
    totalScored: Number(avgSentiment.rows[0]?.count ?? 0),
  });
});

// GET /api/metrics — aggregated pipeline metrics for MC dashboard
analyticsRouter.get("/api/metrics", async (c) => {
  if (isDbAvailable()) {
    // Conversations by status
    const statusCounts = await query(
      "SELECT status, COUNT(*) as count FROM conversations GROUP BY status"
    );

    // Conversations by channel
    const channelCounts = await query(
      "SELECT channel, COUNT(*) as count FROM conversations GROUP BY channel"
    );

    // Today's conversations
    const todayConvs = await query(
      "SELECT COUNT(*) as count FROM conversations WHERE created_at >= CURRENT_DATE"
    );

    // Messages by sender type
    const messageCounts = await query(
      "SELECT sender_type, COUNT(*) as count FROM messages GROUP BY sender_type"
    );

    // Total conversations and messages
    const totalConvs = await query("SELECT COUNT(*) as count FROM conversations");
    const totalMsgs = await query("SELECT COUNT(*) as count FROM messages");

    // DLQ pending
    const dlqPending = await query(
      "SELECT COUNT(*) as count FROM dlq_jobs WHERE status = 'pending' OR status = 'human_review'"
    );

    // Recent conversations (last 7 days, per day)
    const dailyConvs = await query(
      "SELECT DATE(created_at) as date, COUNT(*) as count FROM conversations WHERE created_at >= CURRENT_DATE - INTERVAL '7 days' GROUP BY DATE(created_at) ORDER BY date"
    );

    return c.json({
      conversations: {
        total: totalConvs.rows[0]?.count ?? 0,
        today: todayConvs.rows[0]?.count ?? 0,
        byStatus: Object.fromEntries((statusCounts.rows as Array<{ status: string; count: string | number }>).map((r) => [r.status, Number(r.count)])),
        byChannel: Object.fromEntries((channelCounts.rows as Array<{ channel: string; count: string | number }>).map((r) => [r.channel, Number(r.count)])),
        daily: (dailyConvs.rows as Array<{ date: string; count: string | number }>).map((r) => ({ date: r.date, count: Number(r.count) })),
      },
      messages: {
        total: totalMsgs.rows[0]?.count ?? 0,
        bySender: Object.fromEntries((messageCounts.rows as Array<{ sender_type: string; count: string | number }>).map((r) => [r.sender_type, Number(r.count)])),
      },
      dlq: {
        pending: Number(dlqPending.rows[0]?.count ?? 0),
      },
      cost: await (async () => {
        try {
          const todayCost = await query("SELECT COALESCE(SUM(cost_usd), 0) as total FROM traces WHERE created_at >= CURRENT_DATE");
          const totalCost = await query("SELECT COALESCE(SUM(cost_usd), 0) as total, COUNT(*) as count FROM traces");
          return { todayUsd: Number(todayCost.rows[0]?.total ?? 0), totalUsd: Number(totalCost.rows[0]?.total ?? 0), totalTraces: Number(totalCost.rows[0]?.count ?? 0) };
        } catch { return { todayUsd: 0, totalUsd: 0, totalTraces: 0 }; }
      })(),
      sentiment: await (async () => {
        try {
          const avg = await query("SELECT AVG(sentiment) as avg FROM messages WHERE sentiment IS NOT NULL");
          const declining = await query(
            "SELECT COUNT(*) as count FROM conversations WHERE sentiment_avg < -0.3 AND status != 'closed'"
          );
          return {
            avgSentiment: avg.rows[0]?.avg != null ? Number(Number(avg.rows[0].avg).toFixed(3)) : null,
            decliningCount: Number(declining.rows[0]?.count ?? 0),
          };
        } catch { return { avgSentiment: null, decliningCount: 0 }; }
      })(),
    });
  }

  // In-memory fallback
  return c.json({
    conversations: { total: 0, today: 0, byStatus: {}, byChannel: {}, daily: [] },
    messages: { total: 0, bySender: {} },
    dlq: { pending: 0 },
  });
});
