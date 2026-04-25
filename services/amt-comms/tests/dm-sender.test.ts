import { describe, it, expect, vi, afterEach } from "vitest";
import { sendDm } from "../src/instagram/dm-sender.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("sendDm", () => {
  it("sends DM via Instagram Graph API and returns message ID", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ message_id: "dm-reply-001" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await sendDm({
      recipientId: "user-123",
      text: "Salom! Narxi 150,000 so'm",
      accessToken: "test-token",
    });

    expect(result.sent).toBe(true);
    expect(result.messageId).toBe("dm-reply-001");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://graph.instagram.com/v25.0/me/messages",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          recipient: { id: "user-123" },
          message: { text: "Salom! Narxi 150,000 so'm" },
        }),
      })
    );
  });

  it("returns sent: false on API error", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response("Forbidden", { status: 403 })
    );

    const result = await sendDm({
      recipientId: "user-123",
      text: "test",
      accessToken: "bad-token",
    });

    expect(result.sent).toBe(false);
  });

  it("returns sent: false on network failure", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("Connection refused");
    });

    const result = await sendDm({
      recipientId: "user-123",
      text: "test",
      accessToken: "token",
    });

    expect(result.sent).toBe(false);
  });
});
