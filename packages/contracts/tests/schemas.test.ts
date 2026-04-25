import { describe, it, expect } from "vitest";
import {
  BrandSchema,
  ChannelSchema,
  ConversationSchema,
  TraceSchema,
  type Brand,
  type Channel,
  type Conversation,
  type TraceRecord,
} from "../src/index.js";

describe("BrandSchema", () => {
  it("validates a correct brand", () => {
    const brand: Brand = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      slug: "rent-market",
      name: "Rent Market",
      config: {},
      trustLevel: 1,
      approvedCount: 0,
      status: "active",
      dailyBudget: 5.0,
    };
    expect(BrandSchema.parse(brand)).toEqual(brand);
  });

  it("rejects invalid trust level", () => {
    expect(() =>
      BrandSchema.parse({
        id: "550e8400-e29b-41d4-a716-446655440000",
        slug: "test",
        name: "Test",
        config: {},
        trustLevel: 5,
        approvedCount: 0,
        status: "active",
        dailyBudget: 5.0,
      })
    ).toThrow();
  });

  it("rejects invalid status", () => {
    expect(() =>
      BrandSchema.parse({
        id: "550e8400-e29b-41d4-a716-446655440000",
        slug: "test",
        name: "Test",
        config: {},
        trustLevel: 1,
        approvedCount: 0,
        status: "unknown",
        dailyBudget: 5.0,
      })
    ).toThrow();
  });
});

describe("ChannelSchema", () => {
  it("validates a correct channel", () => {
    const channel: Channel = {
      id: "550e8400-e29b-41d4-a716-446655440001",
      brandId: "550e8400-e29b-41d4-a716-446655440000",
      channelType: "instagram_comments",
      enabled: true,
      config: { accessToken: "token123" },
    };
    expect(ChannelSchema.parse(channel)).toEqual(channel);
  });

  it("rejects invalid channel type", () => {
    expect(() =>
      ChannelSchema.parse({
        id: "550e8400-e29b-41d4-a716-446655440001",
        brandId: "550e8400-e29b-41d4-a716-446655440000",
        channelType: "fax",
        enabled: true,
        config: {},
      })
    ).toThrow();
  });
});

describe("ConversationSchema", () => {
  it("validates a correct conversation", () => {
    const conv: Conversation = {
      id: "550e8400-e29b-41d4-a716-446655440002",
      brandId: "550e8400-e29b-41d4-a716-446655440000",
      externalUserId: "ig_user_123",
      channel: "instagram_dm",
      status: "ai_active",
      ownerType: "ai",
      aiPaused: false,
    };
    expect(ConversationSchema.parse(conv)).toEqual(conv);
  });
});

describe("TraceSchema", () => {
  it("validates a correct trace record", () => {
    const trace: TraceRecord = {
      traceId: "abc123def456",
      brandId: "550e8400-e29b-41d4-a716-446655440000",
      pipeline: "comment_reply",
      step: "guard",
      model: "gpt-4o-mini",
      inputTokens: 120,
      outputTokens: 45,
      costUsd: 0.0003,
      latencyMs: 140,
      guardApproved: true,
    };
    expect(TraceSchema.parse(trace)).toEqual(trace);
  });
});
