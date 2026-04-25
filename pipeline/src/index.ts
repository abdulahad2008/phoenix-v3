import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { createLogger, phoenixMetrics } from "@phoenix/observability";
import { commentReplyPipeline, type PipelineInput } from "./pipelines/comment-reply.js";
import { dmSalesPipeline, type DmSalesInput } from "./pipelines/dm-sales.js";
import { dmReplyPipeline, type DmReplyInput } from "./pipelines/dm-reply.js";
import { stepClassify } from "./steps/classify.js";
import { humanTakeoverPipeline, type TakeoverInput } from "./pipelines/human-takeover.js";
import { startProactiveWorker } from "./workers/proactive-worker.js";
import { startSheetsSyncWorker, SHEETS_SYNC_QUEUE } from "./workers/sheets-sync-worker.js";
import { Worker, Queue } from "bullmq";
import { Redis } from "ioredis";

const logger = createLogger("phoenix-pipeline");

export function createApp() {
  const app = new Hono();

  app.get("/health", (c) =>
    c.json({ status: "ok", service: "phoenix-pipeline" }),
  );

  // POST /pipeline/comment — manually trigger pipeline (for testing / direct invocation)
  app.post("/pipeline/comment", async (c) => {
    const input = (await c.req.json()) as PipelineInput;
    try {
      const result = await commentReplyPipeline(input);
      return c.json(result);
    } catch (error) {
      logger.error({ error: String(error) }, "Pipeline execution failed");
      return c.json(
        { status: "failed", error: String(error) },
        500,
      );
    }
  });

  // POST /pipeline/dm-sales — DM sales pipeline triggered by commercial intent
  app.post("/pipeline/dm-sales", async (c) => {
    const input = (await c.req.json()) as DmSalesInput;
    try {
      const result = await dmSalesPipeline(input);
      return c.json(result);
    } catch (error) {
      logger.error({ error: String(error) }, "DM sales pipeline execution failed");
      return c.json(
        { status: "failed", error: String(error) },
        500,
      );
    }
  });

  // POST /pipeline/takeover — Human takeover flow
  app.post("/pipeline/takeover", async (c) => {
    const input = (await c.req.json()) as TakeoverInput;
    try {
      const result = await humanTakeoverPipeline(input);
      return c.json(result);
    } catch (error) {
      logger.error({ error: String(error) }, "Human takeover pipeline execution failed");
      return c.json(
        { status: "failed", error: String(error) },
        500,
      );
    }
  });

  return app;
}

// FIX(review): unconditional server start → guarded by direct-run check
if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8081);
  const app = createApp();

  // Start BullMQ worker for comment-reply queue
  const redisUrl = process.env.REDIS_URL ?? "redis://redis:6379";
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const composeUrl = process.env.OPENCLAW_URL;

  const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
  const internalKey = process.env.SESSION_SECRET ?? "internal";
  const internalHeaders = { "Content-Type": "application/json", "X-Internal-Key": internalKey };

  const jobsCompleted = phoenixMetrics.pipelineJobsCompleted();
  const jobsFailed = phoenixMetrics.pipelineJobsFailed();
  const persistenceErrors = phoenixMetrics.pipelinePersistenceErrors();

  const worker = new Worker<PipelineInput>(
    "comment-reply",
    async (job) => {
      logger.info({ jobId: job.id, commentId: job.data.commentId }, "Processing comment from queue");
      const result = await commentReplyPipeline(job.data, { composeUrl });
      logger.info({ jobId: job.id, status: result.status }, "Pipeline completed");

      // Persist conversation + messages to DB via phoenix-api
      // 1. Create or find conversation
      const convRes = await fetch(`${apiUrl}/api/conversations`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          brandId: job.data.brandId,
          externalUserId: (job.data as any).username || job.data.userId,
          channel: "instagram_comments",
        }),
      });
      if (!convRes.ok) {
        const errorBody = await convRes.text();
        persistenceErrors.add(1, { brandId: String(job.data.brandId), step: "create_conversation" });
        throw new Error(`Failed to create conversation: ${convRes.status} ${errorBody}`);
      }
      const conv = await convRes.json() as { id: string };
      const convId = conv.id;

      // 2. Save user comment as message
      const userMsgRes = await fetch(`${apiUrl}/api/conversations/${convId}/reply`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({ content: job.data.text, senderType: "human" }),
      });
      if (!userMsgRes.ok) {
        persistenceErrors.add(1, { brandId: String(job.data.brandId), step: "save_user_message" });
        logger.error({ jobId: job.id, convId, status: userMsgRes.status }, "Failed to save user message");
      }

      // 3. Save AI reply as message (if composed)
      const replyText = (result.steps?.compose as any)?.replyText;
      if (replyText) {
        const aiMsgRes = await fetch(`${apiUrl}/api/conversations/${convId}/reply`, {
          method: "POST",
          headers: internalHeaders,
          body: JSON.stringify({ content: replyText, senderType: "ai" }),
        });
        if (!aiMsgRes.ok) {
          persistenceErrors.add(1, { brandId: String(job.data.brandId), step: "save_ai_message" });
          logger.error({ jobId: job.id, convId, status: aiMsgRes.status }, "Failed to save AI message");
        }
      }

      // 4. Set conversation status based on pipeline result
      if (result.status === "awaiting_human" || result.status === "blocked") {
        await fetch(`${apiUrl}/api/conversations/${convId}/takeover`, { method: "POST", headers: internalHeaders });
        // Send Telegram alert for escalated conversations
        try {
          const commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088";
          await fetch(`${commsUrl}/telegram/alert`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: `⚠️ Conversation escalated!\n\nUser: ${job.data.userId}\nComment: "${job.data.text}"\nStatus: ${result.status}\nBrand: ${job.data.brandId}`,
              severity: "warning",
              brandId: String(job.data.brandId),
            }),
          });
        } catch {
          // Non-fatal — alert delivery is best-effort
        }
      }

      logger.info({ jobId: job.id, convId }, "Conversation persisted to DB");

      // Record cost trace (before any potential publish errors)
      const compose = result.steps?.compose as { model?: string; inputTokens?: number; outputTokens?: number; costUsd?: number } | undefined;
      const guard = result.steps?.guard as { approved?: boolean } | undefined;
      const evaluate = result.steps?.evaluate as { score?: number } | undefined;
      if (compose) {
        try {
          const traceRes = await fetch(`${apiUrl}/api/traces`, {
            method: "POST",
            headers: internalHeaders,
            body: JSON.stringify({
              brandId: job.data.brandId,
              pipeline: "comment-reply",
              step: "compose",
              model: compose.model,
              inputTokens: compose.inputTokens,
              outputTokens: compose.outputTokens,
              costUsd: compose.costUsd,
              latencyMs: 0,
              qualityScore: evaluate?.score ?? null,
              guardApproved: guard?.approved ?? null,
            }),
          });
          if (!traceRes.ok) {
            logger.warn({ jobId: job.id, status: traceRes.status }, "Failed to record trace");
          }
        } catch (err) {
          logger.warn({ jobId: job.id, error: String(err) }, "Trace recording error (non-fatal)");
        }
      }

      return result;
    },
    { connection: redis, concurrency: 5 },
  );

  worker.on("failed", (job, error) => {
    jobsFailed.add(1, { brandId: String(job?.data?.brandId ?? "unknown") });
    logger.error({ jobId: job?.id, error: error.message }, "Job failed");
  });

  worker.on("completed", (job) => {
    jobsCompleted.add(1, { brandId: String(job.data.brandId) });
    logger.info({ jobId: job.id }, "Job completed");
  });

  logger.info("BullMQ comment-reply worker started");

  // ─── DM Inbound Worker ──────────────────────────────────────────────────
  interface DmJobData {
    messageId: string;
    brandId: string;
    userId: string;
    username?: string;
    text: string;
    recipientId: string;
    timestamp: string;
  }

  const dmWorker = new Worker<DmJobData>(
    "dm-inbound",
    async (job) => {
      logger.info({ jobId: job.id, messageId: job.data.messageId }, "Processing DM from queue");

      // Step 1: Classify intent
      const classified = await stepClassify(
        { text: job.data.text, brandId: job.data.brandId as any },
        process.env.INTEL_URL,
      );
      logger.info({ jobId: job.id, intent: classified.intent, isCommercial: classified.isCommercial }, "DM classified");

      // Step 2: Route based on intent
      if (classified.isCommercial) {
        // Commercial → DM Sales Pipeline
        const result = await dmSalesPipeline(
          {
            commentId: job.data.messageId,
            brandId: job.data.brandId as any,
            userId: job.data.userId,
            intent: classified.intent,
          },
          { composeUrl, guardUrl: process.env.GUARD_URL, evalUrl: process.env.EVAL_URL, publishUrl: process.env.COMMS_URL, conversationsUrl: apiUrl, sheetsSyncQueue },
        );
        logger.info({ jobId: job.id, status: result.status, convId: result.conversationId }, "DM sales pipeline completed");

        // Persist user message
        if (result.conversationId) {
          try {
            await fetch(`${apiUrl}/api/conversations/${result.conversationId}/reply`, {
              method: "POST",
              headers: internalHeaders,
              body: JSON.stringify({ content: job.data.text, senderType: "human" }),
            });
          } catch { /* non-fatal */ }
        }

        return result;
      } else {
        // Non-commercial → DM Reply Pipeline
        const result = await dmReplyPipeline(
          {
            messageId: job.data.messageId,
            brandId: job.data.brandId as any,
            userId: job.data.userId,
            text: job.data.text,
          },
          { composeUrl, intelUrl: process.env.INTEL_URL, guardUrl: process.env.GUARD_URL, evalUrl: process.env.EVAL_URL, trustUrl: process.env.TRUST_URL, publishUrl: process.env.COMMS_URL, sheetsSyncQueue },
        );
        logger.info({ jobId: job.id, status: result.status }, "DM reply pipeline completed");

        // Persist conversation + messages
        try {
          const convRes = await fetch(`${apiUrl}/api/conversations`, {
            method: "POST",
            headers: internalHeaders,
            body: JSON.stringify({ brandId: job.data.brandId, externalUserId: job.data.username || job.data.userId, channel: "instagram_dm" }),
          });
          if (convRes.ok) {
            const conv = (await convRes.json()) as { id: string };
            await fetch(`${apiUrl}/api/conversations/${conv.id}/reply`, {
              method: "POST",
              headers: internalHeaders,
              body: JSON.stringify({ content: job.data.text, senderType: "human" }),
            });
            if (result.replyText) {
              await fetch(`${apiUrl}/api/conversations/${conv.id}/reply`, {
                method: "POST",
                headers: internalHeaders,
                body: JSON.stringify({ content: result.replyText, senderType: "ai" }),
              });
            }
            if (result.status === "awaiting_human" || result.status === "blocked") {
              await fetch(`${apiUrl}/api/conversations/${conv.id}/takeover`, { method: "POST", headers: internalHeaders });
              // Send Telegram alert for escalated conversations
              try {
                const commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088";
                await fetch(`${commsUrl}/telegram/alert`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    message: `⚠️ Conversation escalated!\n\nUser: ${job.data.userId}\nComment: "${job.data.text}"\nStatus: ${result.status}\nBrand: ${job.data.brandId}`,
                    severity: "warning",
                    brandId: String(job.data.brandId),
                  }),
                });
              } catch {
                // Non-fatal — alert delivery is best-effort
              }
            }
          }
        } catch (err) {
          logger.error({ jobId: job.id, error: String(err) }, "Failed to persist DM conversation");
        }

        return result;
      }
    },
    { connection: redis, concurrency: 3 },
  );

  dmWorker.on("failed", (job, error) => {
    jobsFailed.add(1, { brandId: String(job?.data?.brandId ?? "unknown") });
    logger.error({ jobId: job?.id, error: error.message }, "DM job failed");
  });

  dmWorker.on("completed", (job) => {
    jobsCompleted.add(1, { brandId: String(job.data.brandId) });
    logger.info({ jobId: job.id }, "DM job completed");
  });

  logger.info("BullMQ dm-inbound worker started");

  // ─── Proactive Execution Worker ────────────────────────────────────────
  const { worker: proactiveWorker } = startProactiveWorker({
    connection: redis,
    apiUrl,
    commsUrl: process.env.COMMS_URL ?? "http://amt-comms:8088",
    internalHeaders,
  });

  // ─── Sheets Sync Worker ────────────────────────────────────────────────
  const { worker: sheetsSyncWorker } = startSheetsSyncWorker({
    connection: redis,
    apiUrl,
  });

  const sheetsSyncQueue = new Queue(SHEETS_SYNC_QUEUE, { connection: redis });

  logger.info("Sheets sync worker started");

  // Auto-resume expired pauses every 60s
  const autoResumeTimer = setInterval(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/conversations/auto-resume`, {
        method: 'POST',
        headers: internalHeaders,
      });
      if (res.ok) {
        const data = await res.json() as { resumed: number; ids: string[] };
        if (data.resumed > 0) {
          logger.info({ resumed: data.resumed, ids: data.ids }, "Auto-resumed expired paused conversations");
        }
      }
    } catch {
      // Non-fatal — retry on next interval
    }
  }, 60000);

  serve({ fetch: app.fetch, port }, () => {
    logger.info({ port }, `phoenix-pipeline listening on :${port}`);
  });

  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received — closing workers');
    clearInterval(autoResumeTimer);
    await worker.close();
    await dmWorker.close();
    await proactiveWorker.close();
    await sheetsSyncWorker.close();
    process.exit(0);
  });
}
