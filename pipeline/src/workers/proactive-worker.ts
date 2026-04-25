import { Worker, Queue } from "bullmq";
import type { Redis } from "ioredis";
import { createLogger } from "@phoenix/observability";

const logger = createLogger("proactive-worker");

const PROACTIVE_QUEUE = "proactive-execution";

interface ProactiveAction {
  id: string;
  conversation_id: string;
  action_type: string;
  proposed_message: string;
  brand_id: string;
}

interface StartProactiveWorkerOpts {
  connection: Redis;
  apiUrl?: string;
  commsUrl?: string;
  internalHeaders?: Record<string, string>;
}

export function startProactiveWorker(opts: StartProactiveWorkerOpts) {
  const {
    connection,
    apiUrl = process.env.API_URL ?? "http://phoenix-api:8080",
    commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088",
    internalHeaders = { "Content-Type": "application/json" },
  } = opts;

  const queue = new Queue(PROACTIVE_QUEUE, { connection });

  // Add repeating job — every 5 minutes
  queue.add("execute-approved", {}, {
    repeat: { every: 5 * 60 * 1000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });

  const worker = new Worker(
    PROACTIVE_QUEUE,
    async (job) => {
      logger.info({ jobId: job.id }, "Proactive execution cycle started");

      // Fetch approved actions (all brands)
      let actions: ProactiveAction[];
      try {
        const res = await fetch(`${apiUrl}/api/queued-actions?status=approved&limit=20`, {
          headers: internalHeaders,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
          logger.warn({ status: res.status }, "Failed to fetch approved actions");
          return { processed: 0, skipped: 0, failed: 0 };
        }
        const data = (await res.json()) as { actions: ProactiveAction[] };
        actions = data.actions;
      } catch (err) {
        logger.error({ error: String(err) }, "Proactive fetch failed");
        return { processed: 0, skipped: 0, failed: 0 };
      }

      if (actions.length === 0) {
        return { processed: 0, skipped: 0, failed: 0 };
      }

      logger.info({ count: actions.length }, "Processing approved proactive actions");

      let processed = 0;
      let skipped = 0;
      let failed = 0;

      for (const action of actions) {
        try {
          // Get conversation to find recipient
          const convRes = await fetch(
            `${apiUrl}/api/conversations/${action.conversation_id}`,
            {
              headers: internalHeaders,
              signal: AbortSignal.timeout(3000),
            },
          );
          if (!convRes.ok) {
            logger.warn({ actionId: action.id, conversationId: action.conversation_id }, "Conversation not found, skipping");
            skipped++;
            continue;
          }
          const conv = (await convRes.json()) as {
            external_user_id: string;
            channel: string;
          };

          // Only send DMs (not comments)
          if (conv.channel !== "instagram_dm") {
            logger.info({ actionId: action.id, channel: conv.channel }, "Skipping non-DM action");
            skipped++;
            continue;
          }

          // Send via amt-comms
          const sendRes = await fetch(`${commsUrl}/dm/send`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              recipientId: conv.external_user_id,
              text: action.proposed_message,
            }),
            signal: AbortSignal.timeout(5000),
          });

          if (sendRes.ok) {
            // Mark as sent
            await fetch(`${apiUrl}/api/queued-actions/${action.id}/sent`, {
              method: "POST",
              headers: internalHeaders,
              signal: AbortSignal.timeout(3000),
            });
            logger.info(
              { actionId: action.id, type: action.action_type, brandId: action.brand_id },
              "Proactive action sent",
            );
            processed++;
          } else {
            logger.warn(
              { actionId: action.id, status: sendRes.status },
              "Failed to send proactive DM",
            );
            failed++;
          }
        } catch (err) {
          logger.error(
            { actionId: action.id, error: String(err) },
            "Proactive action execution failed",
          );
          failed++;
        }
      }

      logger.info({ processed, skipped, failed }, "Proactive execution cycle complete");
      return { processed, skipped, failed };
    },
    { connection, concurrency: 1 },
  );

  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, error: error.message }, "Proactive job failed");
  });

  worker.on("completed", (job) => {
    logger.info({ jobId: job.id, result: job.returnvalue }, "Proactive job completed");
  });

  logger.info("Proactive execution worker started (every 5 min)");
  return { queue, worker };
}
