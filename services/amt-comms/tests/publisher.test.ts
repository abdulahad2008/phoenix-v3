import { describe, it, expect, vi, afterEach } from "vitest";
import { replyToComment } from "../src/instagram/publisher.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("replyToComment", () => {
  it("returns published: true and replyId on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "reply_123" }),
    }));

    const result = await replyToComment({
      commentId: "comment_abc",
      replyText: "Thanks for your message!",
      accessToken: "token_xyz",
    });

    expect(result.published).toBe(true);
    expect(result.replyId).toBe("reply_123");
  });

  it("returns published: false on API error (400)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => '{"error":{"message":"Invalid comment ID"}}',
    }));

    const result = await replyToComment({
      commentId: "bad_comment",
      replyText: "Hello",
      accessToken: "token_xyz",
    });

    expect(result.published).toBe(false);
    expect(result.replyId).toBeUndefined();
  });

  it("returns published: false on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network failure")));

    const result = await replyToComment({
      commentId: "comment_abc",
      replyText: "Hello",
      accessToken: "token_xyz",
    });

    expect(result.published).toBe(false);
    expect(result.replyId).toBeUndefined();
  });

  it("builds URL with correct comment ID and encoded message", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "reply_456" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    await replyToComment({
      commentId: "comment_999",
      replyText: "Сизга яхши хизмат!",
      accessToken: "my_token",
    });

    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("/comment_999/replies");
    expect(calledUrl).toContain(encodeURIComponent("Сизга яхши хизмат!"));
    expect(calledUrl).toContain("access_token=my_token");
    expect(calledUrl).toContain("graph.instagram.com/v25.0");
  });

  it("calls fetch with POST method", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "reply_789" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    await replyToComment({
      commentId: "comment_abc",
      replyText: "Hello",
      accessToken: "token_xyz",
    });

    const calledOptions = mockFetch.mock.calls[0][1] as RequestInit;
    expect(calledOptions.method).toBe("POST");
  });
});
