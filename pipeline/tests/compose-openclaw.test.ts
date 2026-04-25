import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { stepCompose, breaker, type ComposeInput } from "../src/steps/compose.js";

const baseInput: ComposeInput = {
  commentId: "comment-1",
  brandId: "brand-1",
  userId: "user-1",
  text: "Bu mahsulot narxi qancha?",
  mediaId: "media-1",
  intent: "price_inquiry",
  isCommercial: true,
};

const OPENCLAW_URL = "http://openclaw-gateway:18789";

describe("stepCompose — OpenClaw HTTP", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    // Reset circuit breaker state between tests so failure counts don't bleed over
    (breaker as unknown as { failureCount: number; _state: string; lastFailureTime: null })
      .failureCount = 0;
    (breaker as unknown as { failureCount: number; _state: string; lastFailureTime: null })
      ._state = "CLOSED";
    (breaker as unknown as { failureCount: number; _state: string; lastFailureTime: null })
      .lastFailureTime = null;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("calls OpenClaw /v1/chat/completions and returns AI reply with confidence 0.85", async () => {
    const mockReply = "Narxlar haqida DM da yozaman, tez javob beraman!";

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: mockReply } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await stepCompose(baseInput, OPENCLAW_URL);

    expect(result.replyText).toBe(mockReply);
    expect(result.confidence).toBe(0.85);

    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    // First call is RAG search, second is OpenRouter
    const openRouterCall = fetchMock.mock.calls.find(
      (c: unknown[]) => (c[0] as string).includes("chat/completions"),
    );
    expect(openRouterCall).toBeDefined();
    const [url, init] = openRouterCall as [string, RequestInit];
    expect(url).toBe(`${OPENCLAW_URL}/v1/chat/completions`);
    expect(init.method).toBe("POST");

    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("anthropic/claude-sonnet-4");
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].role).toBe("user");
    expect(body.messages[1].content).toContain(baseInput.text);
  });

  it("falls back to template with confidence 0.3 when OpenClaw is unavailable (throws)", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("Connection refused");
    });

    const result = await stepCompose(baseInput, OPENCLAW_URL);

    // Must fall back to template, not throw
    expect(result.confidence).toBe(0.3);
    expect(result.replyText).toBe("Narxlar haqida batafsil DM da yozaman! 📩");
  });

  it("falls back to template when OpenClaw returns non-2xx status", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response("Internal Server Error", { status: 500 }),
    );

    const result = await stepCompose(baseInput, OPENCLAW_URL);

    expect(result.confidence).toBe(0.3);
    expect(result.replyText).toBe("Narxlar haqida batafsil DM da yozaman! 📩");
  });

  it("falls back to template with confidence 0.3 when no baseUrl provided", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    const result = await stepCompose(baseInput);

    expect(result.confidence).toBe(0.3);
    expect(result.replyText).toBe("Narxlar haqida batafsil DM da yozaman! 📩");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("falls back to default template for unknown intent when OpenClaw unavailable", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("Connection refused");
    });

    const result = await stepCompose(
      { ...baseInput, intent: "unknown_intent" },
      OPENCLAW_URL,
    );

    expect(result.confidence).toBe(0.3);
    expect(result.replyText).toBe("Rahmat! Savolingizga javob beraman.");
  });

  it("falls back to template when OpenClaw returns empty choices", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await stepCompose(baseInput, OPENCLAW_URL);

    expect(result.confidence).toBe(0.3);
    expect(result.replyText).toBe("Narxlar haqida batafsil DM da yozaman! 📩");
  });

  it("sends Authorization header with OPENROUTER_API_KEY", async () => {
    const originalKey = process.env.OPENROUTER_API_KEY;
    process.env.OPENROUTER_API_KEY = "test-key-abc123";

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Javob" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await stepCompose(baseInput, OPENCLAW_URL);

    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const openRouterCall = fetchMock.mock.calls.find(
      (c: unknown[]) => (c[0] as string).includes("chat/completions"),
    );
    expect(openRouterCall).toBeDefined();
    const [, init] = openRouterCall as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer test-key-abc123");

    process.env.OPENROUTER_API_KEY = originalKey;
  });
});
