import type { BrandSlug } from "./brand-id.js";

// ─── Intent Types ────────────────────────────────────────────────────────────

export const INTENT_TYPES = [
  "positive_feedback",
  "general_question",
  "price_inquiry",
  "product_inquiry",
  "complaint",
  "humor",
  "tag_mention",
  "spam",
  "toxic",
  "ambiguous",
] as const;

export type IntentType = (typeof INTENT_TYPES)[number];

// ─── Inbound Events ──────────────────────────────────────────────────────────

export interface CommentReceivedEvent {
  type: "comment.received.v1";
  brandId: BrandSlug;
  commentId: string;
  postId: string;
  userId: string;
  username: string;
  text: string;
  timestamp: string;
  channelId: string;
}

export interface CommentClassifiedEvent {
  type: "comment.classified.v1";
  brandId: BrandSlug;
  commentId: string;
  intent: IntentType;
  confidence: number;
  shouldReply: boolean;
  shouldTriggerDm: boolean;
}

export interface CommentSkippedEvent {
  type: "comment.skipped.v1";
  brandId: BrandSlug;
  commentId: string;
  reason: string;
}

// ─── Reply Events ─────────────────────────────────────────────────────────────

export interface ReplyComposedEvent {
  type: "reply.composed.v1";
  brandId: BrandSlug;
  commentId: string;
  replyText: string;
  model: string;
  traceId: string;
}

export interface ReplyGuardCheckedEvent {
  type: "reply.guard_checked.v1";
  brandId: BrandSlug;
  commentId: string;
  traceId: string;
  approved: boolean;
  reason?: string;
}

export interface ReplyPublishedEvent {
  type: "reply.published.v1";
  brandId: BrandSlug;
  commentId: string;
  replyId: string;
  replyText: string;
  publishedAt: string;
}

export interface ReplyBlockedEvent {
  type: "reply.blocked.v1";
  brandId: BrandSlug;
  commentId: string;
  reason: string;
  traceId: string;
}

export interface ReplyPublishFailedEvent {
  type: "reply.publish_failed.v1";
  brandId: BrandSlug;
  commentId: string;
  error: string;
  traceId: string;
}

export interface ReplyLowQualityEvent {
  type: "reply.low_quality.v1";
  brandId: BrandSlug;
  commentId: string;
  qualityScore: number;
  traceId: string;
}

// ─── DM Events ───────────────────────────────────────────────────────────────

export interface DmTriggeredEvent {
  type: "dm.triggered.v1";
  brandId: BrandSlug;
  commentId: string;
  userId: string;
  username: string;
  channelId: string;
  triggerReason: string;
}

export interface DmMessageSentEvent {
  type: "dm.message_sent.v1";
  brandId: BrandSlug;
  conversationId: string;
  messageId: string;
  content: string;
  sentAt: string;
}

export interface DmMessageReceivedEvent {
  type: "dm.message_received.v1";
  brandId: BrandSlug;
  conversationId: string;
  messageId: string;
  userId: string;
  content: string;
  receivedAt: string;
}

// ─── Conversation Events ──────────────────────────────────────────────────────

export interface ConversationCreatedEvent {
  type: "conversation.created.v1";
  brandId: BrandSlug;
  conversationId: string;
  externalUserId: string;
  channel: string;
  createdAt: string;
}

export interface ConversationOwnerChangedEvent {
  type: "conversation.owner_changed.v1";
  brandId: BrandSlug;
  conversationId: string;
  previousOwnerType: "ai" | "human";
  newOwnerType: "ai" | "human";
  changedAt: string;
}

export interface ConversationEscalatedEvent {
  type: "conversation.escalated.v1";
  brandId: BrandSlug;
  conversationId: string;
  escalationReason: string;
  escalatedAt: string;
  assignedTo?: string;
}

export interface ConversationClosedEvent {
  type: "conversation.closed.v1";
  brandId: BrandSlug;
  conversationId: string;
  closedAt: string;
  closedBy?: string;
  resolution?: string;
}

// ─── Agent Events ─────────────────────────────────────────────────────────────

export interface AgentSpawnedEvent {
  type: "agent.spawned.v1";
  brandId: BrandSlug;
  agentId: string;
  conversationId: string;
  agentType: string;
  spawnedAt: string;
}

export interface AgentStoppedEvent {
  type: "agent.stopped.v1";
  brandId: BrandSlug;
  agentId: string;
  conversationId: string;
  stoppedAt: string;
  reason?: string;
}

export interface AgentHealthDegradedEvent {
  type: "agent.health_degraded.v1";
  brandId: BrandSlug;
  agentId: string;
  conversationId: string;
  errorCount: number;
  degradedAt: string;
  details?: string;
}

// ─── System Events ─────────────────────────────────────────────────────────────

export interface ProviderFallbackUsedEvent {
  type: "system.provider_fallback_used.v1";
  brandId: BrandSlug;
  primaryProvider: string;
  fallbackProvider: string;
  reason: string;
  traceId: string;
  timestamp: string;
}

export interface BudgetAlertTriggeredEvent {
  type: "system.budget_alert_triggered.v1";
  brandId: BrandSlug;
  dailyBudget: number;
  currentSpend: number;
  alertThreshold: number;
  timestamp: string;
}

// ─── Lead Events ─────────────────────────────────────────────────────────────

export const SALES_STAGES = [
  "qualifying", "offering", "objection_handling", "closing", "ready", "escalated",
] as const;

export type SalesStage = (typeof SALES_STAGES)[number];

export type LeadTemperature = "cold" | "warm" | "hot" | "ready";

export interface LeadQualifiedEvent {
  type: "lead.qualified.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  temperature: LeadTemperature;
  stage: SalesStage;
  purchaseIntent: number;
  qualifiedAt: string;
}

export interface LeadStageChangedEvent {
  type: "lead.stage_changed.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  stageFrom: SalesStage;
  stageTo: SalesStage;
  trigger: string;
  changedAt: string;
}

export interface LeadTemperatureChangedEvent {
  type: "lead.temperature_changed.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  temperatureFrom: LeadTemperature;
  temperatureTo: LeadTemperature;
  trigger: string;
  changedAt: string;
}

export interface SheetsSyncRequestedEvent {
  type: "sheets.sync.requested.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  syncType: "lead.upsert" | "event.append";
  data: Record<string, unknown>;
  requestedAt: string;
}

// ─── Union Type ───────────────────────────────────────────────────────────────

export type PhoenixEvent =
  // Inbound
  | CommentReceivedEvent
  | CommentClassifiedEvent
  | CommentSkippedEvent
  // Reply
  | ReplyComposedEvent
  | ReplyGuardCheckedEvent
  | ReplyPublishedEvent
  | ReplyBlockedEvent
  | ReplyPublishFailedEvent
  | ReplyLowQualityEvent
  // DM
  | DmTriggeredEvent
  | DmMessageSentEvent
  | DmMessageReceivedEvent
  // Conversation
  | ConversationCreatedEvent
  | ConversationOwnerChangedEvent
  | ConversationEscalatedEvent
  | ConversationClosedEvent
  // Agent
  | AgentSpawnedEvent
  | AgentStoppedEvent
  | AgentHealthDegradedEvent
  // System
  | ProviderFallbackUsedEvent
  | BudgetAlertTriggeredEvent
  // Lead
  | LeadQualifiedEvent
  | LeadStageChangedEvent
  | LeadTemperatureChangedEvent
  | SheetsSyncRequestedEvent;
