import { randomUUID } from "crypto";

export type ConversationStatus =
  | "open"
  | "ai_active"
  | "awaiting_human"
  | "human_active"
  | "paused"
  | "closed";

export interface Conversation {
  id: string;
  brandId: string;
  externalUserId: string;
  channel: string;
  status: ConversationStatus;
  ownerType: "ai" | "human";
  aiPaused: boolean;
  assignedTo?: string;
  leadScore: number;
  salesStage?: string;
  summary?: string;
  createdAt: string;
  updatedAt: string;
}

export type ConversationAction =
  | { type: "assign_ai" }
  | { type: "escalate"; reason: string }
  | { type: "assign_human"; operatorId: string }
  | { type: "resume_ai" }
  | { type: "pause" }
  | { type: "unpause" }
  | { type: "close" }
  | { type: "complete" };

export function createConversation(
  brandId: string,
  externalUserId: string,
  channel: string
): Conversation {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    brandId,
    externalUserId,
    channel,
    status: "open",
    ownerType: "ai",
    aiPaused: false,
    leadScore: 0,
    createdAt: now,
    updatedAt: now,
  };
}

// Valid transitions: [fromStatus, actionType] → toStatus
const TRANSITIONS: Record<string, Record<string, ConversationStatus>> = {
  open: {
    assign_ai: "ai_active",
  },
  ai_active: {
    escalate: "awaiting_human",
    complete: "open",
    close: "closed",
  },
  awaiting_human: {
    assign_human: "human_active",
  },
  human_active: {
    resume_ai: "ai_active",
    close: "closed",
    pause: "paused",
  },
  paused: {
    unpause: "human_active",
    resume_ai: "ai_active",
  },
  closed: {},
};

export function transition(
  conv: Conversation,
  action: ConversationAction
): Conversation {
  const validActions = TRANSITIONS[conv.status];
  if (!validActions) {
    throw new Error(
      `No transitions defined for status '${conv.status}'`
    );
  }

  const nextStatus = validActions[action.type];
  if (!nextStatus) {
    throw new Error(
      `Invalid transition: '${action.type}' from status '${conv.status}'`
    );
  }

  const now = new Date().toISOString();
  const next: Conversation = { ...conv, status: nextStatus, updatedAt: now };

  switch (action.type) {
    case "escalate":
      next.ownerType = "human";
      next.aiPaused = true;
      break;
    case "assign_human":
      next.ownerType = "human";
      next.assignedTo = action.operatorId;
      break;
    case "resume_ai":
      next.ownerType = "ai";
      next.aiPaused = false;
      break;
    case "complete":
      // back to open, ownership stays ai
      break;
    case "close":
      // no additional changes
      break;
    default:
      break;
  }

  return next;
}
