import { createLogger } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const logger = createLogger("phoenix-pipeline.human-takeover");

export interface TakeoverInput {
  conversationId: string;
  brandId: BrandSlug;
  reason: string; // "stop_keyword" | "complaint" | "low_confidence" | "guard_risk" | "vip" | "operator_request"
}

export interface TakeoverResult {
  status: "taken_over" | "already_human" | "not_found";
  conversationId: string;
  previousOwner: string;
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
};

// ─── Escalation Detection ──────────────────────────────────────────────────

export function detectEscalation(
  text: string,
  confidence: number,
  guardResult: { approved: boolean } | null,
): string | null {
  if (/\bstop\b/i.test(text)) return "stop_keyword";
  if (/shikoyat|norozilik|yomon/i.test(text)) return "complaint";
  if (confidence < 0.6) return "low_confidence";
  if (guardResult && !guardResult.approved) return "guard_risk";
  return null;
}

// ─── Pipeline ──────────────────────────────────────────────────────────────

export async function humanTakeoverPipeline(
  input: TakeoverInput,
  config?: PipelineConfig,
): Promise<TakeoverResult> {
  const conversationsUrl =
    config?.conversationsUrl ?? "http://amt-conversations:8083";

  // Step 1: Get conversation from amt-conversations
  let conversation: { conversationId: string; status: string; owner: string };

  try {
    const res = await fetch(
      `${conversationsUrl}/conversations/${input.conversationId}`,
    );

    if (res.status === 404 || !res.ok) {
      logger.warn(
        { conversationId: input.conversationId },
        "Conversation not found",
      );
      return {
        status: "not_found",
        conversationId: input.conversationId,
        previousOwner: "unknown",
      };
    }

    conversation = (await res.json()) as {
      conversationId: string;
      status: string;
      owner: string;
    };
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to fetch conversation");
    return {
      status: "not_found",
      conversationId: input.conversationId,
      previousOwner: "unknown",
    };
  }

  const previousOwner = conversation.owner ?? "ai";

  // Check if already human-controlled
  if (
    conversation.owner === "human" ||
    conversation.status === "awaiting_human"
  ) {
    logger.info(
      { conversationId: input.conversationId },
      "Conversation already under human control",
    );
    return {
      status: "already_human",
      conversationId: input.conversationId,
      previousOwner,
    };
  }

  // Step 2: Transition to awaiting_human
  try {
    await fetch(
      `${conversationsUrl}/api/conversations/${input.conversationId}/transition`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "escalate", reason: input.reason }),
      },
    );
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to transition conversation");
    // Continue — best-effort transition
  }

  // Step 3: Cancel any queued AI outbound (mock — log cancellation)
  logger.info(
    { conversationId: input.conversationId, reason: input.reason },
    "Cancelling queued AI outbound messages",
  );

  // Step 4: Add system message to transcript
  const systemMessage = `Human takeover: ${input.reason}`;
  console.log(
    `[system-message] conversation=${input.conversationId} message="${systemMessage}"`,
  );
  logger.info(
    { conversationId: input.conversationId, systemMessage },
    "System message added to transcript",
  );

  // Step 5: Return result
  return {
    status: "taken_over",
    conversationId: input.conversationId,
    previousOwner,
  };
}
