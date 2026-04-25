import { describe, it, expect } from "vitest";
import { evaluateProactiveAction } from "../src/steps/proactive-trigger.js";

const base = {
  brandId: "test",
  conversationId: "conv-1",
  userId: "user-1",
};

describe("evaluateProactiveAction", () => {
  it("suggests upsell for high intent + positive sentiment", () => {
    const result = evaluateProactiveAction({
      ...base,
      intent: "price_inquiry",
      sentiment: { score: 0.5, label: "positive" },
      purchaseIntent: { score: 0.8, signals: [] },
    });
    expect(result).not.toBeNull();
    expect(result!.actionType).toBe("upsell");
    expect(result!.confidence).toBeGreaterThan(0.5);
  });

  it("suggests followup for medium intent", () => {
    const result = evaluateProactiveAction({
      ...base,
      intent: "product_inquiry",
      sentiment: { score: 0, label: "neutral" },
      purchaseIntent: { score: 0.6, signals: [] },
    });
    expect(result).not.toBeNull();
    expect(result!.actionType).toBe("followup");
  });

  it("suggests reengagement for negative complaint", () => {
    const result = evaluateProactiveAction({
      ...base,
      intent: "complaint",
      sentiment: { score: -0.5, label: "negative" },
      purchaseIntent: { score: 0.05, signals: [] },
    });
    expect(result).not.toBeNull();
    expect(result!.actionType).toBe("reengagement");
  });

  it("returns null for low intent neutral message", () => {
    const result = evaluateProactiveAction({
      ...base,
      intent: "humor",
      sentiment: { score: 0.1, label: "neutral" },
      purchaseIntent: { score: 0.05, signals: [] },
    });
    expect(result).toBeNull();
  });

  it("returns null for spam", () => {
    const result = evaluateProactiveAction({
      ...base,
      intent: "spam",
      sentiment: { score: 0, label: "neutral" },
      purchaseIntent: { score: 0, signals: [] },
    });
    expect(result).toBeNull();
  });
});
