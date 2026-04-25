import { describe, it, expect } from "vitest";
import { classify } from "../src/classifier.js";

describe("classify", () => {
  it("classifies price inquiry", () => {
    const result = classify("Bu narxi qancha?", "brand-1");
    expect(result.intent).toBe("price_inquiry");
    expect(result.isCommercial).toBe(true);
    expect(result.needsDm).toBe(true);
    expect(result.confidence).toBeGreaterThan(0.7);
  });

  it("classifies product inquiry", () => {
    const result = classify("Bu rangda bormi?", "brand-1");
    expect(result.intent).toBe("product_inquiry");
    expect(result.isCommercial).toBe(true);
  });

  it("classifies positive feedback", () => {
    const result = classify("Juda yaxshi mahsulot!", "brand-1");
    expect(result.intent).toBe("positive_feedback");
    expect(result.isCommercial).toBe(false);
  });

  it("classifies complaint", () => {
    const result = classify("Yomon xizmat ko'rsatyapsiz", "brand-1");
    expect(result.intent).toBe("complaint");
  });

  it("classifies humor", () => {
    const result = classify("😂😂😂 kulgili", "brand-1");
    expect(result.intent).toBe("humor");
  });

  it("classifies tag mention", () => {
    const result = classify("@do'stim bu sanga", "brand-1");
    expect(result.intent).toBe("tag_mention");
  });

  it("classifies general question", () => {
    const result = classify("Qachon ochilasiz?", "brand-1");
    expect(result.intent).toBe("general_question");
  });

  it("classifies spam", () => {
    const result = classify("Bu spam reklama", "brand-1");
    expect(result.intent).toBe("spam");
  });

  it("classifies toxic", () => {
    const result = classify("Sen axmoqsan", "brand-1");
    expect(result.intent).toBe("toxic");
  });

  it("returns ambiguous for unclear text", () => {
    const result = classify("Salom", "brand-1");
    expect(result.intent).toBe("ambiguous");
    expect(result.confidence).toBeLessThan(0.7);
  });
});

describe("POST /classify", () => {
  it("returns classification result", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Narxi qancha?", brandId: "brand-1" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.intent).toBe("price_inquiry");
  });

  it("returns 400 for missing text", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brandId: "brand-1" }),
    });
    expect(res.status).toBe(400);
  });
});
