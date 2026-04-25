import { stepClassify } from "../steps/classify.js";
import { stepCompose } from "../steps/compose.js";
import { stepGuard } from "../steps/guard.js";
import { stepEvaluate } from "../steps/evaluate.js";
import { stepTrustGate } from "../steps/trust-gate.js";
import { triggerProactiveAction } from "../steps/proactive-trigger.js";
import type { BrandSlug } from "@phoenix/contracts";
import { Queue } from "bullmq";
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../steps/qualify.js";

export interface DmReplyInput {
  messageId: string;
  brandId: BrandSlug;
  userId: string;
  text: string;
}

export interface DmReplyConfig {
  intelUrl?: string;
  composeUrl?: string;
  guardUrl?: string;
  evalUrl?: string;
  trustUrl?: string;
  publishUrl?: string;
  sheetsSyncQueue?: Queue;
}

export interface DmReplyResult {
  status: "sent" | "blocked" | "awaiting_human" | "failed";
  replyText?: string;
  steps: Record<string, unknown>;
}

/**
 * DM reply pipeline for non-commercial intents.
 * Same governance as comment reply (classify→compose→guard→eval→trust→send).
 * Publishes via amt-comms POST /dm/send instead of POST /publish.
 */
export async function dmReplyPipeline(
  input: DmReplyInput,
  config?: DmReplyConfig,
): Promise<DmReplyResult> {
  const steps: Record<string, unknown> = {};
  const publishUrl = config?.publishUrl ?? process.env.COMMS_URL ?? "http://amt-comms:8088";

  // Step 1: Classify
  const classified = await stepClassify(
    { text: input.text, brandId: input.brandId },
    config?.intelUrl,
  );
  steps.classify = classified;

  // Store intelligence data (non-blocking, fire-and-forget)
  const intelligenceUrl = process.env.API_URL ?? "http://phoenix-api:8080";
  fetch(`${intelligenceUrl}/api/intelligence/message`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brandId: input.brandId,
      userId: input.userId,
      sentiment: classified.sentiment.score,
      sentimentLabel: classified.sentiment.label,
      purchaseIntent: classified.purchaseIntent.score,
    }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {}); // Non-fatal — don't await, don't block pipeline

  // Evaluate proactive action based on intelligence (non-blocking)
  triggerProactiveAction({
    brandId: String(input.brandId),
    conversationId: "", // API resolves from userId
    userId: input.userId,
    intent: classified.intent,
    sentiment: classified.sentiment,
    purchaseIntent: classified.purchaseIntent,
  }, process.env.API_URL ?? "http://phoenix-api:8080");

  // Look up conversation for multi-turn context
  let conversationId: string | undefined;
  try {
    const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
    const convRes = await fetch(
      `${apiUrl}/api/conversations?brandId=${input.brandId}&status=open`,
      { signal: AbortSignal.timeout(3000) },
    );
    if (convRes.ok) {
      const data = await convRes.json() as { conversations: Array<{ id: string; external_user_id: string }> };
      const conv = data.conversations.find((c: { id: string; external_user_id: string }) => c.external_user_id === input.userId);
      if (conv) conversationId = conv.id;
    }
  } catch {
    // Conversation lookup failed — proceed without multi-turn context
  }

  // Qualification check
  const phone = extractPhone(input.text);
  const qualification = checkQualification({
    intent: classified.intent,
    purchaseIntent: classified.purchaseIntent.score,
    customerMessageCount: 1,
    text: input.text,
    isGhosted: false,
  });
  steps.qualify = { qualified: qualification.qualified, reason: qualification.reason, phone };

  if (qualification.qualified && config?.sheetsSyncQueue) {
    const temperature = determineTemperature({
      hasPhone: !!phone,
      purchaseIntent: classified.purchaseIntent.score,
      customerMessageCount: 1,
      hasObjection: false,
    });
    const stage = determineSalesStage({
      hasPhone: !!phone,
      purchaseIntent: classified.purchaseIntent.score,
      botSentProductInfo: false,
      hasObjection: false,
      isEscalated: false,
    });
    const readyForHuman = !!phone || stage === "escalated";

    await config.sheetsSyncQueue.add("lead-upsert", {
      syncType: "lead.upsert",
      brandId: String(input.brandId),
      leadKey: `${input.brandId}_${input.userId}`,
      conversationId: conversationId ?? "",
      igUserId: input.userId,
      temperature,
      leadScore: Math.round(classified.purchaseIntent.score * 100),
      currentStage: stage,
      readyForHuman,
      messageCount: 1,
      createdAt: new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
      lastMessageAt: new Date().toISOString(),
    }, { jobId: `lead-${input.brandId}-${input.userId}-${Date.now()}` });
  }

  // Step 2: Compose
  const composed = await stepCompose(
    {
      commentId: input.messageId,
      brandId: input.brandId,
      userId: input.userId,
      text: input.text,
      mediaId: "",
      intent: classified.intent,
      isCommercial: classified.isCommercial,
      conversationId,
    },
    config?.composeUrl,
  );
  steps.compose = composed;

  // Step 3: Guard (MAJBURIY)
  const guarded = await stepGuard(
    {
      replyText: composed.replyText,
      originalComment: input.text,
      intent: classified.intent,
      brandId: input.brandId,
    },
    config?.guardUrl,
  );
  steps.guard = guarded;
  if (!guarded.approved) {
    return { status: "blocked", steps };
  }

  // Step 4: Eval (MAJBURIY)
  const evaluated = await stepEvaluate(
    {
      replyText: composed.replyText,
      commentText: input.text,
      intent: classified.intent,
      brandId: input.brandId,
    },
    config?.evalUrl,
  );
  steps.evaluate = evaluated;
  if (evaluated.score < 50) {
    return { status: "awaiting_human", steps };
  }

  // Step 5: Trust gate
  const trustResult = await stepTrustGate(
    {
      brandId: input.brandId,
      qualityScore: evaluated.score,
      confidence: classified.confidence,
    },
    config?.trustUrl,
  );
  steps.trust = trustResult;
  if (trustResult.decision === "awaiting_human") {
    return { status: "awaiting_human", steps };
  }

  // Step 6: Send DM
  try {
    const res = await fetch(`${publishUrl}/dm/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientId: input.userId, text: composed.replyText }),
    });
    if (!res.ok) {
      return { status: "failed", replyText: composed.replyText, steps };
    }
  } catch {
    return { status: "failed", replyText: composed.replyText, steps };
  }

  return { status: "sent", replyText: composed.replyText, steps };
}
