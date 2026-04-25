import type { Conversation } from "./state-machine.js";

export interface OutboxGateResult {
  allowed: boolean;
  reason?: string;
}

export function checkOutboundAllowed(
  conv: Conversation,
  senderType: "ai" | "human"
): OutboxGateResult {
  // AI messages blocked when:
  // 1. ownerType === "human"
  // 2. aiPaused === true
  // 3. status === "closed"
  if (senderType === "ai") {
    if (conv.ownerType === "human") {
      return { allowed: false, reason: "human_takeover_active" };
    }
    if (conv.aiPaused) {
      return { allowed: false, reason: "ai_paused" };
    }
    if (conv.status === "closed") {
      return { allowed: false, reason: "conversation_closed" };
    }
  }

  // Human messages always allowed except when closed
  if (conv.status === "closed") {
    return { allowed: false, reason: "conversation_closed" };
  }

  return { allowed: true };
}
