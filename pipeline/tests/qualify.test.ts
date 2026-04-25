import { describe, it, expect } from "vitest";
import {
  checkQualification,
  determineTemperature,
  determineSalesStage,
  extractPhone,
  type QualifyInput,
  type QualifyResult,
} from "../src/steps/qualify.js";

describe("extractPhone", () => {
  it("extracts +998 format", () => {
    expect(extractPhone("Mening raqamim +998901234567")).toBe("+998901234567");
  });
  it("extracts 998 without plus", () => {
    expect(extractPhone("998901234567 shu raqamga yozing")).toBe("+998901234567");
  });
  it("extracts spaced format", () => {
    expect(extractPhone("90 123 45 67 raqam")).toBe("+998901234567");
  });
  it("extracts dashed format", () => {
    expect(extractPhone("90-123-45-67")).toBe("+998901234567");
  });
  it("returns null for no phone", () => {
    expect(extractPhone("Salom, narxi qancha?")).toBeNull();
  });
});

describe("checkQualification", () => {
  it("qualifies on price_inquiry intent", () => {
    const input: QualifyInput = { intent: "price_inquiry", purchaseIntent: 0.3, customerMessageCount: 1, text: "narxi qancha?", isGhosted: false };
    expect(checkQualification(input).qualified).toBe(true);
  });
  it("qualifies on high purchase intent", () => {
    const input: QualifyInput = { intent: "general_question", purchaseIntent: 0.6, customerMessageCount: 1, text: "bu mahsulot haqida", isGhosted: false };
    expect(checkQualification(input).qualified).toBe(true);
  });
  it("qualifies on explicit buy keyword", () => {
    const input: QualifyInput = { intent: "general_question", purchaseIntent: 0.2, customerMessageCount: 1, text: "buyurtma bermoqchiman", isGhosted: false };
    expect(checkQualification(input).qualified).toBe(true);
  });
  it("disqualifies spam", () => {
    const input: QualifyInput = { intent: "spam", purchaseIntent: 0.8, customerMessageCount: 5, text: "buyurtma bermoqchiman", isGhosted: false };
    expect(checkQualification(input).qualified).toBe(false);
  });
  it("disqualifies toxic", () => {
    const input: QualifyInput = { intent: "toxic", purchaseIntent: 0.3, customerMessageCount: 2, text: "narxi qancha?", isGhosted: false };
    expect(checkQualification(input).qualified).toBe(false);
  });
  it("disqualifies ghosted", () => {
    const input: QualifyInput = { intent: "price_inquiry", purchaseIntent: 0.6, customerMessageCount: 3, text: "narxi qancha?", isGhosted: true };
    expect(checkQualification(input).qualified).toBe(false);
  });
});

describe("determineTemperature", () => {
  it("returns ready when phone is present", () => {
    expect(determineTemperature({ hasPhone: true, purchaseIntent: 0.3, customerMessageCount: 1, hasObjection: false })).toBe("ready");
  });
  it("returns hot on high purchase intent", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.85, customerMessageCount: 3, hasObjection: false })).toBe("hot");
  });
  it("returns warm on active conversation", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.4, customerMessageCount: 3, hasObjection: false })).toBe("warm");
  });
  it("returns cold on initial inquiry", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.3, customerMessageCount: 1, hasObjection: false })).toBe("cold");
  });
});

describe("determineSalesStage", () => {
  it("returns ready when phone is present", () => {
    expect(determineSalesStage({ hasPhone: true, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: false })).toBe("ready");
  });
  it("returns closing on high purchase intent", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.85, botSentProductInfo: true, hasObjection: false, isEscalated: false })).toBe("closing");
  });
  it("returns objection_handling when objection present", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.4, botSentProductInfo: true, hasObjection: true, isEscalated: false })).toBe("objection_handling");
  });
  it("returns offering when bot sent product info", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.4, botSentProductInfo: true, hasObjection: false, isEscalated: false })).toBe("offering");
  });
  it("returns qualifying by default", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: false })).toBe("qualifying");
  });
  it("returns escalated when escalated", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: true })).toBe("escalated");
  });
});
