import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  humanTakeoverPipeline,
  detectEscalation,
  type TakeoverInput,
} from "../src/pipelines/human-takeover.js";

const baseInput: TakeoverInput = {
  conversationId: "conv-123",
  brandId: "brand-1",
  reason: "stop_keyword",
};

function mockFetchForTakeover(overrides: Record<string, unknown> = {}) {
  const responses: Record<string, unknown> = {
    "/conversations/conv-123": {
      conversationId: "conv-123",
      status: "active",
      owner: "ai",
    },
    "/transition": { success: true, newStatus: "awaiting_human" },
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

describe("detectEscalation", () => {
  it('detects "STOP" keyword (case-insensitive)', () => {
    expect(detectEscalation("Please STOP messaging me", 0.9, null)).toBe("stop_keyword");
    expect(detectEscalation("stop", 0.9, null)).toBe("stop_keyword");
    expect(detectEscalation("Stop this now", 0.8, null)).toBe("stop_keyword");
  });

  it("detects complaint keywords (Uzbek/multilingual)", () => {
    expect(detectEscalation("Bu shikoyat bo'yicha", 0.8, null)).toBe("complaint");
    expect(detectEscalation("norozilik bor", 0.8, null)).toBe("complaint");
    expect(detectEscalation("Bu yomon xizmat", 0.7, null)).toBe("complaint");
  });

  it("detects low confidence", () => {
    expect(detectEscalation("some text", 0.4, null)).toBe("low_confidence");
    expect(detectEscalation("another message", 0.59, null)).toBe("low_confidence");
    expect(detectEscalation("border case", 0.6, null)).toBeNull(); // exactly 0.6 is NOT low
  });

  it("returns null for normal text with high confidence", () => {
    expect(detectEscalation("Mahsulot qachon yetadi?", 0.85, null)).toBeNull();
    expect(detectEscalation("Rahmat!", 0.92, { approved: true })).toBeNull();
    expect(detectEscalation("Narxi qancha?", 0.75, { approved: true })).toBeNull();
  });

  it("detects guard_risk when guardResult is not approved", () => {
    expect(detectEscalation("some text", 0.8, { approved: false })).toBe("guard_risk");
  });

  it("stop_keyword takes priority over low_confidence", () => {
    // stop keyword should be matched first before confidence check
    expect(detectEscalation("stop", 0.3, null)).toBe("stop_keyword");
  });
});

describe("humanTakeoverPipeline", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns taken_over status on successful takeover", async () => {
    globalThis.fetch = mockFetchForTakeover();

    const result = await humanTakeoverPipeline(baseInput, {
      conversationsUrl: "http://localhost:9010",
    });

    expect(result.status).toBe("taken_over");
    expect(result.conversationId).toBe("conv-123");
  });

  it("includes previousOwner in result", async () => {
    globalThis.fetch = mockFetchForTakeover();

    const result = await humanTakeoverPipeline(baseInput, {
      conversationsUrl: "http://localhost:9010",
    });

    expect(result.previousOwner).toBeDefined();
    expect(typeof result.previousOwner).toBe("string");
  });

  it("returns already_human when conversation already has human owner", async () => {
    globalThis.fetch = mockFetchForTakeover({
      "/conversations/conv-123": {
        conversationId: "conv-123",
        status: "awaiting_human",
        owner: "human",
      },
    });

    const result = await humanTakeoverPipeline(baseInput, {
      conversationsUrl: "http://localhost:9010",
    });

    expect(result.status).toBe("already_human");
  });

  it("returns not_found when conversation does not exist", async () => {
    globalThis.fetch = vi.fn(async () => new Response("Not Found", { status: 404 }));

    const result = await humanTakeoverPipeline(baseInput, {
      conversationsUrl: "http://localhost:9010",
    });

    expect(result.status).toBe("not_found");
  });

  it("adds system message to transcript during takeover", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    globalThis.fetch = mockFetchForTakeover();

    await humanTakeoverPipeline(baseInput, {
      conversationsUrl: "http://localhost:9010",
    });

    // System message should be logged (or we can verify via the result)
    // The pipeline logs the system message addition
    const logCalls = logSpy.mock.calls.map((c) => c.join(" "));
    const hasSystemMessage = logCalls.some(
      (call) => call.includes("Human takeover") || call.includes("stop_keyword"),
    );
    expect(hasSystemMessage).toBe(true);

    logSpy.mockRestore();
  });

  it("handles different escalation reasons correctly", async () => {
    const reasons = [
      "stop_keyword",
      "complaint",
      "low_confidence",
      "guard_risk",
      "vip",
      "operator_request",
    ] as const;

    for (const reason of reasons) {
      globalThis.fetch = mockFetchForTakeover();

      const result = await humanTakeoverPipeline(
        { ...baseInput, reason },
        { conversationsUrl: "http://localhost:9010" },
      );

      expect(result.status).toBe("taken_over");
    }
  });
});
