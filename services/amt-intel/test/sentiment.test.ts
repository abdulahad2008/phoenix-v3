import { describe, it, expect } from "vitest";
import { scoreSentiment } from "../src/sentiment.js";

describe("scoreSentiment", () => {
  // Positive sentiment
  it("scores positive Uzbek words as positive", () => {
    const result = scoreSentiment("Zo'r mahsulot, juda yaxshi!");
    expect(result.score).toBeGreaterThan(0.3);
    expect(result.label).toBe("positive");
  });

  // Negative sentiment
  it("scores negative Uzbek words as negative", () => {
    const result = scoreSentiment("Yomon sifat, norozilik bildiraman");
    expect(result.score).toBeLessThan(-0.3);
    expect(result.label).toBe("negative");
  });

  // Neutral
  it("scores neutral text as neutral", () => {
    const result = scoreSentiment("Bu nima?");
    expect(result.score).toBeGreaterThanOrEqual(-0.3);
    expect(result.score).toBeLessThanOrEqual(0.3);
    expect(result.label).toBe("neutral");
  });

  // Emoji
  it("handles emoji sentiment", () => {
    expect(scoreSentiment("😍🔥").score).toBeGreaterThan(0.3);
    expect(scoreSentiment("😡👎").score).toBeLessThan(-0.3);
  });

  // Mixed
  it("handles mixed positive and negative", () => {
    const result = scoreSentiment("Yaxshi lekin qimmat");
    expect(result.score).toBeGreaterThan(-0.5);
    expect(result.score).toBeLessThan(0.5);
  });

  // Edge cases
  it("handles empty string", () => {
    const result = scoreSentiment("");
    expect(result.score).toBe(0);
    expect(result.label).toBe("neutral");
  });

  it("clamps score to [-1, 1]", () => {
    const result = scoreSentiment("Zo'r ajoyib super barakalla rahmat yaxshi");
    expect(result.score).toBeLessThanOrEqual(1.0);
    expect(result.score).toBeGreaterThanOrEqual(-1.0);
  });

  // Confidence
  it("returns low confidence for no keyword matches", () => {
    const result = scoreSentiment("salom");
    expect(result.confidence).toBeLessThan(0.5);
  });

  it("returns higher confidence for multiple matches", () => {
    const result = scoreSentiment("Zo'r, ajoyib, barakalla!");
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  // Toxic words (stronger negative)
  it("scores toxic words as strongly negative", () => {
    const result = scoreSentiment("axmoq");
    expect(result.score).toBeLessThan(-0.3);
    expect(result.label).toBe("negative");
  });

  // Russian mixed
  it("handles Russian positive words", () => {
    const result = scoreSentiment("Спасибо, отлично!");
    expect(result.score).toBeGreaterThan(0);
  });
});
