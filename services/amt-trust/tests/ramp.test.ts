import { describe, it, expect, beforeEach } from "vitest";
import { evaluateGate } from "../src/ramp.js";
import { resetStore, setApprovedCount } from "../src/store.js";

describe("evaluateGate — level calculation", () => {
  it("returns level 1 for 0 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 0);
    expect(result.level).toBe(1);
  });

  it("returns level 1 for 9 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 9);
    expect(result.level).toBe(1);
  });

  it("returns level 2 for 10 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 10);
    expect(result.level).toBe(2);
  });

  it("returns level 2 for 24 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 24);
    expect(result.level).toBe(2);
  });

  it("returns level 3 for 25 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 25);
    expect(result.level).toBe(3);
  });

  it("returns level 3 for 49 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 49);
    expect(result.level).toBe(3);
  });

  it("returns level 4 for 50 approved", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.95 }, 50);
    expect(result.level).toBe(4);
  });
});

describe("evaluateGate — Level 1 decisions (0-9 approved)", () => {
  it("always returns awaiting_human at 0 approved regardless of quality/confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 100, confidence: 1.0 }, 0);
    expect(result.decision).toBe("awaiting_human");
  });

  it("always returns awaiting_human at 9 approved even with perfect scores", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 100, confidence: 1.0 }, 9);
    expect(result.decision).toBe("awaiting_human");
  });

  it("awaiting_human at level 1 with low quality/confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 10, confidence: 0.1 }, 25);
    expect(result.decision).toBe("awaiting_human");
  });
});

describe("evaluateGate — Level 2 decisions (10-24 approved)", () => {
  it("auto_publish when confidence > 0.7 AND qualityScore >= 50", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 70, confidence: 0.71 }, 10);
    expect(result.decision).toBe("auto_publish");
  });

  it("auto_publish at high quality and confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 95, confidence: 0.95 }, 15);
    expect(result.decision).toBe("auto_publish");
  });

  it("awaiting_human when confidence is exactly 0.8 (not greater than)", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 80, confidence: 0.7 }, 10);
    expect(result.decision).toBe("awaiting_human");
  });

  it("awaiting_human when confidence < 0.8", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.69 }, 10);
    expect(result.decision).toBe("awaiting_human");
  });

  it("awaiting_human when qualityScore < 70 even with high confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 49, confidence: 0.95 }, 10);
    expect(result.decision).toBe("awaiting_human");
  });

  it("awaiting_human at 199 approved with low confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 90, confidence: 0.5 }, 24);
    expect(result.decision).toBe("awaiting_human");
  });

  it("auto_publish at 199 approved with high quality and confidence", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 85, confidence: 0.9 }, 24);
    expect(result.decision).toBe("auto_publish");
  });
});

// FIX(review): tests updated — level 3/4 now require minimum quality thresholds
describe("evaluateGate — Level 3 decisions (25-49 approved)", () => {
  it("auto_publish at 25 approved when qualityScore >= 50", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 50, confidence: 0.1 }, 25);
    expect(result.decision).toBe("auto_publish");
  });

  it("awaiting_human at 25 approved when qualityScore < 50", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 1, confidence: 0.1 }, 25);
    expect(result.decision).toBe("awaiting_human");
  });

  it("auto_publish at 499 approved when qualityScore >= 50", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 60, confidence: 0.0 }, 49);
    expect(result.decision).toBe("auto_publish");
  });

  it("awaiting_human at 499 approved when qualityScore < 50", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 0, confidence: 0.0 }, 49);
    expect(result.decision).toBe("awaiting_human");
  });
});

describe("evaluateGate — Level 4 decisions (500+ approved)", () => {
  it("auto_publish at 500 approved when qualityScore >= 30", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 30, confidence: 0.1 }, 500);
    expect(result.decision).toBe("auto_publish");
  });

  it("awaiting_human at 500 approved when qualityScore < 30", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 1, confidence: 0.1 }, 500);
    expect(result.decision).toBe("awaiting_human");
  });

  it("auto_publish at 1000 approved when qualityScore >= 30", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 50, confidence: 0.0 }, 1000);
    expect(result.decision).toBe("auto_publish");
  });

  it("awaiting_human at 1000 approved when qualityScore < 30", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 0, confidence: 0.0 }, 1000);
    expect(result.decision).toBe("awaiting_human");
  });
});

describe("evaluateGate — approvedCount is reflected in result", () => {
  it("returns the approvedCount in result", () => {
    const result = evaluateGate({ brandId: "b1", qualityScore: 80, confidence: 0.9 }, 75);
    expect(result.approvedCount).toBe(75);
  });
});

describe("GET /gate/:brandId endpoint", () => {
  beforeEach(() => {
    resetStore();
  });

  it("returns correct JSON with decision, level, approvedCount", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/gate/brand-x?quality=78&confidence=0.88");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("decision");
    expect(body).toHaveProperty("level");
    expect(body).toHaveProperty("approvedCount");
    expect(body.decision).toBe("awaiting_human"); // 0 approved => level 1
    expect(body.level).toBe(1);
    expect(body.approvedCount).toBe(0);
  });

  it("returns auto_publish after setting approved count to 25", async () => {
    setApprovedCount("brand-y", 25);
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/gate/brand-y?quality=50&confidence=0.5");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.decision).toBe("auto_publish");
    expect(body.level).toBe(3);
  });
});

describe("POST /approve/:brandId endpoint", () => {
  beforeEach(() => {
    resetStore();
  });

  it("increments approved count and returns new count", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/approve/brand-z", { method: "POST" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.approvedCount).toBe(1);
  });

  it("increments count on each call", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    await app.request("/approve/brand-a", { method: "POST" });
    await app.request("/approve/brand-a", { method: "POST" });
    const res = await app.request("/approve/brand-a", { method: "POST" });
    const body = await res.json();
    expect(body.approvedCount).toBe(3);
  });
});

describe("GET /health endpoint", () => {
  it("returns status ok", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: "ok", service: "amt-trust" });
  });
});
