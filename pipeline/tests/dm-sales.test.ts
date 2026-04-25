import { describe, it, expect, vi, afterEach } from "vitest";
import { dmSalesPipeline, releaseLock, type DmSalesInput } from "../src/pipelines/dm-sales.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
  releaseLock("wolteruz", "user-dm-1");
});

const baseInput: DmSalesInput = {
  commentId: "trigger-comment-1",
  brandId: "wolteruz" as any,
  userId: "user-dm-1",
  intent: "price_inquiry",
};

function mockFetch(overrides: Record<string, any> = {}) {
  const responses: Record<string, any> = {
    "/api/conversations": { id: "conv-dm-1" },
    "/dm/send": { sent: true, messageId: "dm-msg-1" },
    "/check": { approved: true, flags: [] },
    "/score": { score: 85, details: {} },
    ...overrides,
  };

  return vi.fn(async (url: string | Request, init?: RequestInit) => {
    const u = typeof url === "string" ? url : url.url;
    for (const [path, body] of Object.entries(responses)) {
      if (u.includes(path)) {
        return new Response(JSON.stringify(body), {
          status: path === "/api/conversations" ? 201 : 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return new Response("Not Found", { status: 404 });
  });
}

describe("dmSalesPipeline — with governance", () => {
  it("happy path: creates conversation, sends disclosure, composes, guard+eval, sends DM", async () => {
    globalThis.fetch = mockFetch();

    const result = await dmSalesPipeline(baseInput, {
      conversationsUrl: "http://localhost:8080",
      guardUrl: "http://localhost:8083",
      evalUrl: "http://localhost:8084",
      publishUrl: "http://localhost:8088",
      composeUrl: "http://localhost:9001",
    });

    expect(result.status).toBe("conversation_created");
    expect(result.conversationId).toBe("conv-dm-1");
    expect(result.messagesCount).toBeGreaterThanOrEqual(2);
  });

  it("guard blocked → escalated", async () => {
    globalThis.fetch = mockFetch({
      "/check": { approved: false, blockedReason: "toxic_content", flags: ["profanity"] },
    });

    const result = await dmSalesPipeline(baseInput, {
      conversationsUrl: "http://localhost:8080",
      guardUrl: "http://localhost:8083",
      evalUrl: "http://localhost:8084",
      publishUrl: "http://localhost:8088",
    });

    expect(result.status).toBe("escalated");
  });

  it("low quality → escalated", async () => {
    globalThis.fetch = mockFetch({
      "/score": { score: 30, details: {} },
    });

    const result = await dmSalesPipeline(baseInput, {
      conversationsUrl: "http://localhost:8080",
      guardUrl: "http://localhost:8083",
      evalUrl: "http://localhost:8084",
      publishUrl: "http://localhost:8088",
    });

    expect(result.status).toBe("escalated");
  });
});
