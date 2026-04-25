import { stepClassify } from "../steps/classify.js";
import { stepCompose } from "../steps/compose.js";
import { stepGuard } from "../steps/guard.js";
import { stepEvaluate } from "../steps/evaluate.js";
import { stepTrustGate } from "../steps/trust-gate.js";
import { stepPublish } from "../steps/publish.js";
import type { BrandSlug } from "@phoenix/contracts";

export interface PipelineInput {
  commentId: string;
  brandId: BrandSlug;
  userId: string;
  text: string;
  mediaId: string;
}

export interface PipelineConfig {
  intelUrl?: string;
  composeUrl?: string;
  guardUrl?: string;
  evalUrl?: string;
  trustUrl?: string;
  publishUrl?: string;
}

export interface PipelineResult {
  status: "published" | "blocked" | "awaiting_human" | "failed";
  steps: Record<string, unknown>;
}

/**
 * 7-step mandatory pipeline for comment replies.
 *
 * Every comment MUST pass through all applicable steps.
 * Guard/eval/trust cannot be skipped.
 *
 * Steps:
 *   1. Classify  — determine intent via amt-intel
 *   2. Compose   — generate reply (mock / OpenClaw)
 *   3. Guard     — safety check via amt-guard (MANDATORY, fail-safe)
 *   4. Evaluate  — quality score via amt-eval
 *   5. Trust     — trust gate via amt-trust
 *   6. Publish   — send via amt-comms
 *   7. (result)  — return pipeline outcome
 */
export async function commentReplyPipeline(
  input: PipelineInput,
  config?: PipelineConfig,
): Promise<PipelineResult> {
  const steps: Record<string, unknown> = {};

  // Step 1: Classify intent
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

  // Step 2: Compose reply
  const composed = await stepCompose(
    {
      commentId: input.commentId,
      brandId: input.brandId,
      userId: input.userId,
      text: input.text,
      mediaId: input.mediaId,
      intent: classified.intent,
      isCommercial: classified.isCommercial,
    },
    config?.composeUrl,
  );
  steps.compose = composed;

  // Step 3: Guard check (MANDATORY — cannot skip)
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

  // Step 4: Quality score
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

  // Step 6: Publish
  const published = await stepPublish(
    {
      commentId: input.commentId,
      brandId: input.brandId,
      replyText: composed.replyText,
    },
    config?.publishUrl,
  );
  steps.publish = published;

  // Step 7: Return result
  return { status: "published", steps };
}
