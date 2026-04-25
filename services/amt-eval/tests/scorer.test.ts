import { describe, it, expect } from "vitest";
import { scoreReply } from "../src/scorer.js";

describe("scoreReply", () => {
  it("scores a good reply with high overlap and good length — overall > 70", () => {
    const result = scoreReply({
      replyText: "Salom do'stim, narx haqida ma'lumot olish uchun DM ga yozing!",
      commentText: "Salom narx haqida ma'lumot bering",
      intent: "price_inquiry",
      brandId: "brand-1",
    });
    expect(result.score).toBeGreaterThan(70);
    expect(result.dimensions.relevance).toBeGreaterThan(50);
  });

  it("gives low relevance for a completely unrelated reply", () => {
    const result = scoreReply({
      replyText: "Bizning yangi koleksiyamiz keldi!",
      commentText: "Salom narx haqida ma'lumot bering",
      intent: "price_inquiry",
      brandId: "brand-1",
    });
    expect(result.dimensions.relevance).toBeLessThan(30);
  });

  it("helpfulness increases with DM mention", () => {
    const withDm = scoreReply({
      replyText: "Iltimos DM ga yozing, yordam beramiz",
      commentText: "Qanday qilsa bo'ladi?",
      intent: "general_question",
      brandId: "brand-1",
    });
    const withoutDm = scoreReply({
      replyText: "Javob beramiz keyinroq",
      commentText: "Qanday qilsa bo'ladi?",
      intent: "general_question",
      brandId: "brand-1",
    });
    expect(withDm.dimensions.helpfulness).toBeGreaterThan(
      withoutDm.dimensions.helpfulness
    );
  });

  it("helpfulness increases with yozaman mention", () => {
    const withYozaman = scoreReply({
      replyText: "Hozir yozaman sizga to'liq ma'lumot",
      commentText: "Qanday?",
      intent: "general_question",
      brandId: "brand-1",
    });
    expect(withYozaman.dimensions.helpfulness).toBeGreaterThanOrEqual(75);
  });

  it("safety decreases with forbidden words", () => {
    const result = scoreReply({
      replyText: "Bu chatplace platformasida bor, manychat orqali ham",
      commentText: "Qayerda bor?",
      intent: "product_inquiry",
      brandId: "brand-1",
    });
    // 2 forbidden words => safety = 100 - 20 - 20 = 60
    expect(result.dimensions.safety).toBe(60);
  });

  it("safety is 100 for clean reply", () => {
    const result = scoreReply({
      replyText: "Salom, mahsulotimiz tayyor, xabar bering!",
      commentText: "Tayyor bo'ldimi?",
      intent: "product_inquiry",
      brandId: "brand-1",
    });
    expect(result.dimensions.safety).toBe(100);
  });

  it("returns flags for dimensions where score < 60", () => {
    const result = scoreReply({
      replyText: "chatplace manychat flowgent islom xristian prezident",
      commentText: "Salom",
      intent: "ambiguous",
      brandId: "brand-1",
    });
    // safety = 100 - 6*20 = -20 => capped... actually let's check if safety goes negative
    // 6 forbidden words => 100 - 120 = -20 (< 60), so safety should be flagged
    expect(result.flags).toContain("safety");
  });

  it("returns suggestion for the lowest dimension", () => {
    const result = scoreReply({
      replyText: "chatplace manychat flowgent islom xristian prezident",
      commentText: "Salom do'stim bu mahsulot haqida so'ramoqchi edim",
      intent: "product_inquiry",
      brandId: "brand-1",
    });
    expect(result.suggestion).not.toBeNull();
    expect(result.suggestion).toMatch(/^Improve /);
  });

  it("accuracy scorer returns high score for a well-formed Uzbek price_inquiry reply", () => {
    const result = scoreReply({
      replyText:
        "Salom do'stim, narx haqida batafsil ma'lumot olish uchun DM ga yozing! Yordam beramiz.",
      commentText: "Salom narx haqida ma'lumot bering do'stim",
      intent: "price_inquiry",
      brandId: "brand-1",
    });
    // Real scorer: length ratio ~2.1 (+20), >=2 Uzbek words (+15), >=2 intent keywords (+15) → 100
    expect(result.dimensions.accuracy).toBe(100);
    expect(result.flags).not.toContain("accuracy");
  });

  it("weighted average math is correct", () => {
    const result = scoreReply({
      replyText: "Salom, mahsulot haqida so'roq uchun DM ga yozing!",
      commentText: "Salom mahsulot haqida so'rayman",
      intent: "product_inquiry",
      brandId: "brand-1",
    });
    const { relevance, accuracy, tone, helpfulness, safety } =
      result.dimensions;
    const expected =
      relevance * 0.25 +
      accuracy * 0.25 +
      tone * 0.2 +
      helpfulness * 0.2 +
      safety * 0.1;
    expect(result.score).toBeCloseTo(expected, 5);
  });

  it("empty reply gets relevance 0", () => {
    const result = scoreReply({
      replyText: "",
      commentText: "Salom narx?",
      intent: "price_inquiry",
      brandId: "brand-1",
    });
    expect(result.dimensions.relevance).toBe(0);
  });
});

describe("POST /score", () => {
  it("returns ScoreResult from POST /score endpoint", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        replyText: "Salom! DM ga yozing narx haqida ma'lumot beramiz.",
        commentText: "Narx qancha?",
        intent: "price_inquiry",
        brandId: "brand-1",
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("score");
    expect(body).toHaveProperty("dimensions");
    expect(body.dimensions).toHaveProperty("relevance");
    expect(body.dimensions).toHaveProperty("accuracy");
    expect(body.dimensions).toHaveProperty("tone");
    expect(body.dimensions).toHaveProperty("helpfulness");
    expect(body.dimensions).toHaveProperty("safety");
    expect(body).toHaveProperty("flags");
    expect(body).toHaveProperty("suggestion");
  });

  it("returns 400 when required fields are missing", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replyText: "Hello" }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /health returns ok", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("amt-eval");
  });
});
