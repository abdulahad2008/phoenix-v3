import { describe, it, expect } from "vitest";
import { scorePurchaseIntent } from "../src/purchase-intent.js";

describe("scorePurchaseIntent", () => {
  it("scores price inquiry as high intent", () => {
    const result = scorePurchaseIntent("Narxi qancha?", "price_inquiry");
    expect(result.score).toBeGreaterThanOrEqual(0.6);
  });

  it("scores product inquiry as medium-high intent", () => {
    const result = scorePurchaseIntent("Bu rangda bormi?", "product_inquiry");
    expect(result.score).toBeGreaterThanOrEqual(0.5);
  });

  it("scores explicit buy intent keywords as high", () => {
    const result = scorePurchaseIntent("Buyurtma bermoqchiman", "general_question");
    expect(result.score).toBeGreaterThanOrEqual(0.7);
  });

  it("scores complaint as low intent", () => {
    const result = scorePurchaseIntent("Yomon xizmat", "complaint");
    expect(result.score).toBeLessThanOrEqual(0.2);
  });

  it("scores spam/toxic as zero intent", () => {
    expect(scorePurchaseIntent("spam", "spam").score).toBe(0);
    expect(scorePurchaseIntent("jinni", "toxic").score).toBe(0);
  });

  it("scores positive feedback as low-medium intent", () => {
    const result = scorePurchaseIntent("Zo'r mahsulotlar!", "positive_feedback");
    expect(result.score).toBeGreaterThanOrEqual(0.2);
    expect(result.score).toBeLessThanOrEqual(0.5);
  });

  it("clamps to [0, 1]", () => {
    const result = scorePurchaseIntent(
      "Narxi qancha, zakaz qilaman, buyurtma, olmoqchiman, sotib olaman",
      "price_inquiry",
    );
    expect(result.score).toBeLessThanOrEqual(1.0);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it("returns signals array with matched keywords", () => {
    const result = scorePurchaseIntent("Buyurtma bermoqchiman, narxi qancha", "price_inquiry");
    expect(result.signals.length).toBeGreaterThan(0);
  });

  it("scores delivery/payment keywords as interest", () => {
    const result = scorePurchaseIntent("Yetkazib berasizmi? Payme orqali to'layman", "general_question");
    expect(result.score).toBeGreaterThanOrEqual(0.5);
  });

  it("scores Russian buy keywords", () => {
    const result = scorePurchaseIntent("Хочу заказать, сколько стоит?", "general_question");
    expect(result.score).toBeGreaterThanOrEqual(0.5);
  });

  it("handles empty text with intent base score", () => {
    const result = scorePurchaseIntent("", "price_inquiry");
    expect(result.score).toBeGreaterThanOrEqual(0.3);
  });
});
