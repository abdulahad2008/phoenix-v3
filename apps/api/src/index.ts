import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { healthRouter } from "./routes/health.js";
import { brandsRouter } from "./routes/brands.js";
import { brandProfileRouter } from "./routes/brand-profile.js";
import { conversationsRouter } from "./routes/conversations.js";
import { channelsRouter } from "./routes/channels.js";
import { kbRouter } from "./routes/kb.js";
import { analyticsRouter } from "./routes/analytics.js";
import { agentsRouter } from "./routes/agents.js";
import { trustRouter } from "./routes/trust.js";
import { costGovernanceRouter } from "./routes/cost-governance.js";
import { retentionRouter } from "./routes/retention.js";
import { attentionRouter } from "./routes/attention.js";
import { intelligenceRouter } from "./routes/intelligence.js";
import { queuedActionsRouter } from "./routes/queued-actions.js";
import { monitorRouter } from "./routes/monitor.js";
import { sseRouter } from "./routes/sse.js";
import { corsMiddleware } from "./middleware/cors.js";
import { securityHeadersMiddleware } from "./middleware/security-headers.js";
import { rateLimitMiddleware } from "./middleware/rate-limit.js";
import { errorHandler } from "./middleware/error-handler.js";
import { tracingMiddleware } from "./middleware/tracing.js";
import { authMiddleware } from "./middleware/auth.js";
import { authRouter } from "./routes/auth.js";
import leadEventsRoutes from "./routes/lead-events.js";
import { webhooksRouter } from "./routes/webhooks.js";

export function createApp() {
  const app = new Hono();
  app.use("*", corsMiddleware);
  app.use("*", securityHeadersMiddleware);
  app.use("*", rateLimitMiddleware);
  app.use("*", errorHandler);
  app.use("*", tracingMiddleware);
  app.use("*", authMiddleware);
  app.route("/", healthRouter);
  app.route("/", authRouter);
  app.route("/", brandsRouter);
  app.route("/", brandProfileRouter);
  app.route("/", conversationsRouter);
  app.route("/", channelsRouter);
  app.route("/", kbRouter);
  app.route("/", analyticsRouter);
  app.route("/", agentsRouter);
  app.route("/", trustRouter);
  app.route("/", costGovernanceRouter);
  app.route("/", retentionRouter);
  app.route("/", attentionRouter);
  app.route("/", intelligenceRouter);
  app.route("/", queuedActionsRouter);
  app.route("/", monitorRouter);
  app.route("/", sseRouter);
  app.route("/api/lead-events", leadEventsRoutes);
  app.route("/", webhooksRouter);
  return app;
}

// Only start server when run directly
if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8080);
  const app = createApp();
  serve({ fetch: app.fetch, port }, () => { console.log(`phoenix-api listening on :${port}`); });

  process.on('SIGTERM', () => {
    console.log('SIGTERM received — shutting down gracefully');
    process.exit(0);
  });
}
