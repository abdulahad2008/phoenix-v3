import { describe, it, expect } from "vitest";
import { classify } from "../src/classifier.js";

describe("classify — intelligence fields", () => {
  it("returns sentiment and purchaseIntent alongside intent", () => {
    const result = classify("Narxi qancha?", "rent-market");
    expect(result).toHaveProperty("intent", "price_inquiry");
    expect(result).toHaveProperty("sentiment");
    expect(result).toHaveProperty("purchaseIntent");
    expect(typeof result.sentiment.score).toBe("number");
    expect(typeof result.sentiment.label).toBe("string");
    expect(typeof result.sentiment.confidence).toBe("number");
    expect(typeof result.purchaseIntent.score).toBe("number");
    expect(Array.isArray(result.purchaseIntent.signals)).toBe(true);
  });

  it("returns positive sentiment for praise", () => {
    const result = classify("Ajoyib mahsulot, rahmat!", "rent-market");
    expect(result.sentiment.score).toBeGreaterThan(0.3);
    expect(result.sentiment.label).toBe("positive");
  });

  it("returns high purchase intent for price inquiry with buy words", () => {
    const result = classify("Narxi qancha, buyurtma bermoqchiman", "rent-market");
    expect(result.purchaseIntent.score).toBeGreaterThanOrEqual(0.6);
  });

  it("returns negative sentiment for complaints", () => {
    const result = classify("Yomon sifat, shikoyat", "rent-market");
    expect(result.sentiment.score).toBeLessThan(-0.3);
    expect(result.sentiment.label).toBe("negative");
  });

  it("returns zero purchase intent for toxic", () => {
    const result = classify("axmoq", "rent-market");
    expect(result.purchaseIntent.score).toBe(0);
  });

  it("preserves existing classify behavior (intent, confidence, isCommercial, needsDm)", () => {
    const result = classify("Narxi qancha?", "rent-market");
    expect(result.intent).toBe("price_inquiry");
    expect(result.confidence).toBe(0.85);
    expect(result.isCommercial).toBe(true);
    expect(result.needsDm).toBe(true);
    expect(typeof result.reasoning).toBe("string");
  });
});
