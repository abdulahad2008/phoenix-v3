import type { BrandSlug } from "./brand-id.js";

// ─── Comment Commands ─────────────────────────────────────────────────────────

export interface PostCommentReplyCommand {
  type: "cmd.post_comment_reply";
  brandId: BrandSlug;
  commentId: string;
  replyText: string;
  traceId: string;
}

export interface RetryCommentReplyCommand {
  type: "cmd.retry_comment_reply";
  brandId: BrandSlug;
  commentId: string;
  previousTraceId: string;
  reason: string;
}

// ─── DM Commands ──────────────────────────────────────────────────────────────

export interface SendDirectMessageCommand {
  type: "cmd.send_direct_message";
  brandId: BrandSlug;
  conversationId: string;
  recipientId: string;
  content: string;
  traceId?: string;
}

// ─── Conversation Commands ────────────────────────────────────────────────────

export interface TakeOverConversationCommand {
  type: "cmd.take_over_conversation";
  brandId: BrandSlug;
  conversationId: string;
  operatorId: string;
  reason?: string;
}

export interface PauseAutomationCommand {
  type: "cmd.pause_automation";
  brandId: BrandSlug;
  conversationId: string;
  pausedBy: string;
  reason?: string;
}

export interface ResumeAutomationCommand {
  type: "cmd.resume_automation";
  brandId: BrandSlug;
  conversationId: string;
  resumedBy: string;
}

// ─── Agent Commands ───────────────────────────────────────────────────────────

export interface SpawnAgentCommand {
  type: "cmd.spawn_agent";
  brandId: BrandSlug;
  conversationId: string;
  agentType: string;
  config?: Record<string, unknown>;
}

export interface StopAgentCommand {
  type: "cmd.stop_agent";
  brandId: BrandSlug;
  agentId: string;
  conversationId: string;
  reason?: string;
}

// ─── Observability Commands ───────────────────────────────────────────────────

export interface RecordTraceCommand {
  type: "cmd.record_trace";
  brandId: BrandSlug;
  traceId: string;
  pipeline: string;
  step: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  latencyMs: number;
  qualityScore?: number;
  guardApproved?: boolean;
  error?: string;
}

// ─── Union Type ───────────────────────────────────────────────────────────────

export type PhoenixCommand =
  | PostCommentReplyCommand
  | RetryCommentReplyCommand
  | SendDirectMessageCommand
  | TakeOverConversationCommand
  | PauseAutomationCommand
  | ResumeAutomationCommand
  | SpawnAgentCommand
  | StopAgentCommand
  | RecordTraceCommand;
