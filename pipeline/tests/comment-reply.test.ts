import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { commentReplyPipeline, type PipelineInput } from "../src/pipelines/comment-reply.js";

const baseInput: PipelineInput = {
  commentId: "comment-1",
  brandId: "brand-1",
  userId: "user-1",
  text: "Bu narxi qancha?",
  mediaId: "media-1",
};

// Helper to build mock fetch responses for the happy path
function mockFetchResponses(overrides: Record<string, unknown> = {}) {
  const responses: Record<string, unknown> = {
    // classify
    "/classify": {
      intent: "price_inquiry",
      confidence: 0.9,
      isCommercial: true,
      needsDm: true,
      reasoning: "User asking about price",
      sentiment: { score: 0, label: "neutral", confidence: 0.2 },
      purchaseIntent: { score: 0.5, signals: ["intent:price_inquiry"] },
    },
    // guard
    "/check": { approved: true, flags: [] },
    // evaluate
    "/score": { score: 85, details: { relevance: 90, tone: 80 } },
    // trust gate
    "/gate/brand-1": { decision: "auto_reply", reason: "trusted_brand" },
    // publish
    "/publish": { published: true, replyId: "reply-123" },
    ...overrides,
  };

  return vi.fn(async (urlOrRequest: string | Request, _init?: RequestInit) => {
    const url = typeof urlOrRequest === "string" ? urlOrRequest : urlOrRequest.url;
    for (const [path, body] of Object.entries(responses)) {
      if (url.includes(path)) {
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return new Response("Not Found", { status: 404 });
  });
}

describe("commentReplyPipeline", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("full happy path — status published", async () => {
    globalThis.fetch = mockFetchResponses();

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    expect(result.status).toBe("published");
    expect(result.steps.classify).toBeDefined();
    expect(result.steps.compose).toBeDefined();
    expect(result.steps.guard).toBeDefined();
    expect(result.steps.evaluate).toBeDefined();
    expect(result.steps.trust).toBeDefined();
    expect(result.steps.publish).toBeDefined();
  });

  it("guard rejects — status blocked", async () => {
    globalThis.fetch = mockFetchResponses({
      "/check": { approved: false, blockedReason: "toxic_content", flags: ["profanity"] },
    });

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    expect(result.status).toBe("blocked");
    // Should stop after guard — no evaluate, trust, or publish
    expect(result.steps.classify).toBeDefined();
    expect(result.steps.compose).toBeDefined();
    expect(result.steps.guard).toBeDefined();
    expect(result.steps.evaluate).toBeUndefined();
    expect(result.steps.trust).toBeUndefined();
    expect(result.steps.publish).toBeUndefined();
  });

  it("low quality score (< 50) — status awaiting_human", async () => {
    globalThis.fetch = mockFetchResponses({
      "/score": { score: 30, details: { relevance: 20, tone: 40 } },
    });

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    expect(result.status).toBe("awaiting_human");
    expect(result.steps.evaluate).toBeDefined();
    expect((result.steps.evaluate as { score: number }).score).toBe(30);
    // Should stop after eval — no trust or publish
    expect(result.steps.trust).toBeUndefined();
    expect(result.steps.publish).toBeUndefined();
  });

  it("trust gate awaiting_human — status awaiting_human", async () => {
    globalThis.fetch = mockFetchResponses({
      "/gate/brand-1": { decision: "awaiting_human", reason: "new_brand" },
    });

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    expect(result.status).toBe("awaiting_human");
    expect(result.steps.trust).toBeDefined();
    expect((result.steps.trust as { decision: string }).decision).toBe("awaiting_human");
    expect(result.steps.publish).toBeUndefined();
  });

  it("records all step outputs in result.steps", async () => {
    globalThis.fetch = mockFetchResponses();

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    const stepKeys = Object.keys(result.steps);
    expect(stepKeys).toContain("classify");
    expect(stepKeys).toContain("compose");
    expect(stepKeys).toContain("guard");
    expect(stepKeys).toContain("evaluate");
    expect(stepKeys).toContain("trust");
    expect(stepKeys).toContain("publish");
    expect(stepKeys).toHaveLength(6);
  });

  it("guard failure is fail-safe — circuit breaker OPEN blocks", async () => {
    // Simulate guard being completely unavailable (fetch throws)
    globalThis.fetch = vi.fn(async (urlOrRequest: string | Request) => {
      const url = typeof urlOrRequest === "string" ? urlOrRequest : urlOrRequest.url;
      if (url.includes("/check")) {
        throw new Error("Connection refused");
      }
      // Other services work normally
      if (url.includes("/classify")) {
        return new Response(
          JSON.stringify({
            intent: "price_inquiry",
            confidence: 0.9,
            isCommercial: true,
            needsDm: true,
            reasoning: "price",
            sentiment: { score: 0, label: "neutral", confidence: 0.2 },
            purchaseIntent: { score: 0.5, signals: [] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    expect(result.status).toBe("blocked");
    const guard = result.steps.guard as { approved: boolean; blockedReason: string };
    expect(guard.approved).toBe(false);
    expect(guard.blockedReason).toBe("guard_unavailable");
  });

  it("classifier fallback produces ambiguous intent", async () => {
    globalThis.fetch = vi.fn(async (urlOrRequest: string | Request) => {
      const url = typeof urlOrRequest === "string" ? urlOrRequest : urlOrRequest.url;
      if (url.includes("/classify")) {
        throw new Error("Connection refused");
      }
      if (url.includes("/check")) {
        return new Response(
          JSON.stringify({ approved: true, flags: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/score")) {
        return new Response(
          JSON.stringify({ score: 85, details: {} }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/gate/")) {
        return new Response(
          JSON.stringify({ decision: "auto_reply", reason: "ok" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/publish")) {
        return new Response(
          JSON.stringify({ published: true, replyId: "reply-456" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const result = await commentReplyPipeline(baseInput, {
      intelUrl: "http://localhost:9001",
      guardUrl: "http://localhost:9002",
      evalUrl: "http://localhost:9003",
      trustUrl: "http://localhost:9004",
      publishUrl: "http://localhost:9005",
    });

    const classify = result.steps.classify as { intent: string; confidence: number };
    expect(classify.intent).toBe("ambiguous");
    expect(classify.confidence).toBe(0);
  });
});

describe("health endpoint", () => {
  it("returns ok", async () => {
    // Dynamic import to avoid side-effect of starting server
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/health");
    const body = await res.json();
    expect(body).toEqual({ status: "ok", service: "phoenix-pipeline" });
  });
});
