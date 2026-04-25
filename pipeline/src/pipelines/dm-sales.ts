import { createLogger } from "@phoenix/observability";
import { stepGuard } from "../steps/guard.js";
import { stepEvaluate } from "../steps/evaluate.js";
import { stepCompose } from "../steps/compose.js";
import { loadBrandConfig } from "../brand-config.js";
import type { BrandSlug, SalesStage } from "@phoenix/contracts";
import { Queue } from "bullmq";
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../steps/qualify.js";

const logger = createLogger("phoenix-pipeline.dm-sales");

export interface DmSalesInput {
  commentId: string;
  brandId: BrandSlug;
  userId: string;
  intent: string;
  conversationId?: string;
}

export interface DmSalesResult {
  status: "conversation_created" | "lock_conflict" | "escalated" | "failed";
  conversationId?: string;
  salesStage: string;
  messagesCount: number;
}

export type PipelineConfig = {
  intelUrl?: string;
  composeUrl?: string;
  guardUrl?: string;
  evalUrl?: string;
  trustUrl?: string;
  publishUrl?: string;
  conversationsUrl?: string;
  takeoverUrl?: string;
  sheetsSyncQueue?: Queue;
};

// ─── Lead Lock (in-memory, Redis SETNX in production) ─────────────────────

const leadLocks = new Map<string, number>();
const LOCK_TTL_MS = 30 * 60 * 1000; // 30 minutes

function lockKey(brandId: string, userId: string): string {
  return `${brandId}:${userId}`;
}

export function acquireLock(brandId: string, userId: string): boolean {
  const key = lockKey(brandId, userId);
  const now = Date.now();
  const existing = leadLocks.get(key);
  if (existing !== undefined && now < existing) return false;
  leadLocks.set(key, now + LOCK_TTL_MS);
  return true;
}

export function releaseLock(brandId: string, userId: string): void {
  leadLocks.delete(lockKey(brandId, userId));
}

const DM_DISCLOSURE_DEFAULT = "Salom! Men AI yordamchiman. Sizga qanday yordam beray? (AI javoblarni to'xtatish uchun STOP yozing)";

// ─── Pipeline ──────────────────────────────────────────────────────────────

export async function dmSalesPipeline(
  input: DmSalesInput,
  config?: PipelineConfig,
): Promise<DmSalesResult> {
  const apiUrl = config?.conversationsUrl ?? process.env.API_URL ?? "http://phoenix-api:8080";
  const publishUrl = config?.publishUrl ?? process.env.COMMS_URL ?? "http://amt-comms:8088";
  const brandConfig = loadBrandConfig(input.brandId);
  const disclosure = brandConfig?.disclosure?.dm_first_message ?? DM_DISCLOSURE_DEFAULT;
  const internalHeaders = { "Content-Type": "application/json", "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" };

  // Step 1: Create or reuse conversation
  let conversationId = input.conversationId;
  if (!conversationId) {
    try {
      const res = await fetch(`${apiUrl}/api/conversations`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          brandId: input.brandId,
          externalUserId: input.userId,
          channel: "instagram_dm",
        }),
      });
      if (!res.ok) {
        logger.error({ status: res.status }, "Failed to create conversation");
        return { status: "failed", salesStage: "qualifying", messagesCount: 0 };
      }
      const data = (await res.json()) as { id: string };
      conversationId = data.id;
    } catch (error) {
      logger.error({ error: String(error) }, "Conversation creation threw");
      return { status: "failed", salesStage: "qualifying", messagesCount: 0 };
    }
  }

  logger.info({ conversationId }, "DM conversation ready");

  // Step 2: Acquire lead lock
  const locked = acquireLock(input.brandId, input.userId);
  if (!locked) {
    logger.warn({ brandId: input.brandId, userId: input.userId }, "Lead lock conflict");
    return { status: "lock_conflict", conversationId, salesStage: "qualifying", messagesCount: 0 };
  }

  try {
    let messagesCount = 0;

    // Step 3: Send AI disclosure message (only for new conversations, not existing ones)
    if (!input.conversationId) {
      try {
        await fetch(`${publishUrl}/dm/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipientId: input.userId, text: disclosure }),
        });
        messagesCount++;
      } catch (err) {
        logger.warn({ error: String(err) }, "Failed to send disclosure DM");
      }
    }

    // NOTE: Intelligence data (sentiment, purchaseIntent) is stored by the upstream
    // comment-reply or dm-reply pipeline that classified the message and triggered
    // the DM sales flow. No need to store again here — dm-sales receives pre-classified intent.

    // Step 4: Compose sales reply
    const composed = await stepCompose(
      {
        commentId: input.commentId,
        brandId: input.brandId,
        userId: input.userId,
        text: `DM sales: ${input.intent}`,
        mediaId: "",
        intent: input.intent,
        isCommercial: true,
        conversationId,
      },
      config?.composeUrl,
    );

    // Step 5: Guard check (MAJBURIY — spec rule #2)
    const guarded = await stepGuard(
      {
        replyText: composed.replyText,
        originalComment: input.intent,
        intent: input.intent,
        brandId: input.brandId,
      },
      config?.guardUrl,
    );

    if (!guarded.approved) {
      logger.warn({ conversationId, reason: guarded.blockedReason }, "DM reply blocked by guard");
      return { status: "escalated", conversationId, salesStage: "escalated", messagesCount };
    }

    // Step 6: Eval score (MAJBURIY — spec rule #2)
    const evaluated = await stepEvaluate(
      {
        replyText: composed.replyText,
        commentText: input.intent,
        intent: input.intent,
        brandId: input.brandId,
      },
      config?.evalUrl,
    );

    if (evaluated.score < 50) {
      logger.warn({ conversationId, score: evaluated.score }, "DM reply low quality");
      return { status: "escalated", conversationId, salesStage: "escalated", messagesCount };
    }

    // Step 7: Send DM reply
    try {
      await fetch(`${publishUrl}/dm/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: input.userId, text: composed.replyText }),
      });
      messagesCount++;
    } catch (err) {
      logger.error({ error: String(err) }, "Failed to send DM reply");
    }

    // Step 8: Save messages to DB
    try {
      await fetch(`${apiUrl}/api/conversations/${conversationId}/reply`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({ content: composed.replyText, senderType: "ai" }),
      });
    } catch {
      // Non-fatal
    }

    // Step 9: Qualification check
    const phone = extractPhone(input.intent);
    const qualification = checkQualification({
      intent: input.intent,
      purchaseIntent: 0,
      customerMessageCount: messagesCount,
      text: input.intent,
      isGhosted: false,
    });

    let currentStage: SalesStage = "qualifying";
    if (qualification.qualified) {
      currentStage = determineSalesStage({
        hasPhone: !!phone,
        purchaseIntent: 0,
        botSentProductInfo: true,
        hasObjection: false,
        isEscalated: false,
      });

      if (config?.sheetsSyncQueue) {
        const temperature = determineTemperature({
          hasPhone: !!phone,
          purchaseIntent: 0,
          customerMessageCount: messagesCount,
          hasObjection: false,
        });
        const readyForHuman = currentStage === "ready" || currentStage === "escalated";

        // Record lead event in DB (fire-and-forget)
        fetch(`${apiUrl}/api/lead-events`, {
          method: "POST",
          headers: internalHeaders,
          body: JSON.stringify({
            brandId: input.brandId,
            conversationId,
            igUserId: input.userId,
            leadKey: `${input.brandId}_${input.userId}`,
            eventType: "qualified",
            stageTo: currentStage,
            temperature,
            detail: { reason: qualification.reason },
          }),
          signal: AbortSignal.timeout(3000),
        }).catch(() => {});

        // Enqueue sheets sync
        await config.sheetsSyncQueue.add("lead-upsert", {
          syncType: "lead.upsert",
          brandId: String(input.brandId),
          leadKey: `${input.brandId}_${input.userId}`,
          conversationId,
          igUserId: input.userId,
          temperature,
          leadScore: 0,
          currentStage,
          readyForHuman,
          messageCount: messagesCount,
          createdAt: new Date().toISOString(),
          lastUpdatedAt: new Date().toISOString(),
          lastMessageAt: new Date().toISOString(),
        }, { jobId: `lead-${input.brandId}-${input.userId}-${Date.now()}` });

        // Enqueue event
        await config.sheetsSyncQueue.add("event-append", {
          syncType: "event.append",
          brandId: String(input.brandId),
          leadKey: `${input.brandId}_${input.userId}`,
          conversationId,
          igUserId: input.userId,
          eventType: "qualified",
          eventDetail: `${currentStage} (${temperature})`,
          eventTrigger: qualification.reason,
          eventTimestamp: new Date().toISOString(),
        });

        logger.info({ leadKey: `${input.brandId}_${input.userId}`, stage: currentStage, temperature }, "Lead qualified and enqueued");
      }

      // Update conversation sales_stage in DB
      fetch(`${apiUrl}/api/conversations/${conversationId}`, {
        method: "PATCH",
        headers: internalHeaders,
        body: JSON.stringify({ salesStage: currentStage }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }

    logger.info({ conversationId, salesStage: currentStage, messagesCount }, "DM sales pipeline complete");
    return { status: "conversation_created", conversationId, salesStage: currentStage, messagesCount };
  } finally {
    // Lock intentionally left held — TTL or explicit release
  }
}
