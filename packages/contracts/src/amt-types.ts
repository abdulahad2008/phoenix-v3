// AMT Inbox v3 — Shared Types

export type TrustLevel = "L1" | "L2" | "L3" | "L4";

export type Controller =
  | { kind: "ai"; trustLevel: TrustLevel }
  | { kind: "human"; userId: string }
  | { kind: "paused"; until: string; reason?: string; pausedBy: string };

export type MessageAuthor =
  | { kind: "customer" }
  | { kind: "ai"; modelId: string; traceId: string; qualityScore: number }
  | { kind: "human"; userId: string };

export interface AmtMessage {
  id: string;
  conversationId: string;
  author: MessageAuthor;
  content: string;
  sentAt: string;
  deliveryStatus: "pending" | "sent" | "delivered" | "read" | "failed";
  language: "uz-latn" | "uz-cyrl" | "ru" | "en" | "unknown";
  intents: string[];
  sentiment: number;
}

export interface AmtConversation {
  id: string;
  channel: "instagram_dm" | "instagram_comment" | "story_reply";
  externalUserId: string;
  controller: Controller;
  trustLevel: TrustLevel;
  status: "open" | "closed" | "snoozed";
  assigneeId: string | null;
  tags: string[];
  attentionScore: number;
  windowExpiresAt: string;
  createdAt: string;
  lastActivityAt: string;
  optInSource: "comment" | "story" | "ad" | "direct" | "website";
  intelligence: {
    sentimentTrajectory: number[];
    purchaseIntent: number;
    detectedLanguage: string;
    lifetimeValue?: number;
  };
}

export interface QueuedAction {
  id: string;
  conversationId: string;
  actionType: "followup" | "upsell" | "reengagement" | "cart_recovery" | "birthday" | "custom";
  proposedMessage: string;
  reason: string;
  confidence: number;
  expectedOutcome: string;
  status: "pending" | "approved" | "rejected" | "sent" | "expired";
  createdAt: string;
  expiresAt: string;
}

export interface FeedbackSignal {
  messageId: string;
  rating: "positive" | "negative";
  reasons?: ("wrong_price" | "cold_tone" | "wrong_language" | "outdated" | "hallucinated" | "other")[];
  note?: string;
  createdBy: string;
  createdAt: string;
}

export interface AttentionScoreBreakdown {
  aiQualityLow: number;
  sentimentDeclining: number;
  windowExpiring: number;
  humanRequested: number;
  repeatedQuestion: number;
  priceNegotiation: number;
  resolvedBonus: number;
  total: number;
}
