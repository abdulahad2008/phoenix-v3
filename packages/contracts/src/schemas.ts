import { z } from "zod";
import type { BrandUUID, BrandSlug, BrandIdInput } from "./brand-id.js";

// ─── Brand Schema ─────────────────────────────────────────────────────────────

export const BrandSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  config: z.record(z.unknown()),
  trustLevel: z.number().int().min(1).max(4),
  approvedCount: z.number().int().min(0),
  status: z.enum(["active", "paused", "archived"]),
  dailyBudget: z.number().min(0),
});

export type Brand = Omit<z.infer<typeof BrandSchema>, "id" | "slug"> & {
  id: BrandUUID;
  slug: BrandSlug;
};

// ─── Channel Schema ───────────────────────────────────────────────────────────

export const ChannelSchema = z.object({
  id: z.string().uuid(),
  brandId: z.string().uuid(),
  channelType: z.enum([
    "instagram_comments",
    "instagram_dm",
    "story_mention",
    "telegram",
    "whatsapp",
    "web_widget",
  ]),
  enabled: z.boolean(),
  config: z.record(z.unknown()),
});

export type Channel = Omit<z.infer<typeof ChannelSchema>, "brandId"> & {
  brandId: BrandUUID;
};

// ─── Conversation Schema ──────────────────────────────────────────────────────

export const ConversationSchema = z.object({
  id: z.string().uuid(),
  brandId: z.string().uuid(),
  externalUserId: z.string().min(1),
  channel: z.string().min(1),
  status: z.enum([
    "open",
    "ai_active",
    "awaiting_human",
    "human_active",
    "paused",
    "closed",
  ]),
  ownerType: z.enum(["ai", "human"]),
  aiPaused: z.boolean().default(false),
  assignedTo: z.string().uuid().optional(),
  leadScore: z.number().min(0).max(100).optional(),
  salesStage: z.string().optional(),
  summary: z.string().optional(),
});

export type Conversation = Omit<z.infer<typeof ConversationSchema>, "brandId"> & {
  brandId: BrandUUID;
};

// ─── Trace Schema ─────────────────────────────────────────────────────────────

export const TraceSchema = z.object({
  traceId: z.string().min(1),
  brandId: z.string().uuid(),
  pipeline: z.string().min(1),
  step: z.string().min(1),
  model: z.string().optional(),
  inputTokens: z.number().int().min(0).optional(),
  outputTokens: z.number().int().min(0).optional(),
  costUsd: z.number().min(0).optional(),
  latencyMs: z.number().int().min(0),
  qualityScore: z.number().min(0).max(100).optional(),
  guardApproved: z.boolean().optional(),
  error: z.string().optional(),
});

export type TraceRecord = Omit<z.infer<typeof TraceSchema>, "brandId"> & {
  brandId: BrandUUID;
};

// ─── Message Schema ───────────────────────────────────────────────────────────

export const MessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderType: z.enum(["ai", "human", "system"]),
  content: z.string().min(1),
  metadata: z.record(z.unknown()),
});

export type Message = z.infer<typeof MessageSchema>;

// ─── User Schema ──────────────────────────────────────────────────────────────

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(["viewer", "manager", "admin"]),
  name: z.string().optional(),
});

export type User = z.infer<typeof UserSchema>;

// ─── Request Input Schemas ───────────────────────────────────────────────────

/** brandId accepts UUID or slug */
const brandIdInput = z.string().min(1).max(100);

export const CreateConversationInput = z.object({
  brandId: brandIdInput,
  externalUserId: z.string().min(1).max(500),
  channel: z.enum(["instagram_comments", "instagram_dm", "story_mention", "telegram", "whatsapp", "web_widget"]).optional().default("instagram_dm"),
});

export type CreateConversationInput = z.infer<typeof CreateConversationInput>;

export const ReplyInput = z.object({
  content: z.string().min(1).max(10000),
  senderType: z.enum(["ai", "human", "system"]).optional().default("human"),
});

export type ReplyInput = z.infer<typeof ReplyInput>;
