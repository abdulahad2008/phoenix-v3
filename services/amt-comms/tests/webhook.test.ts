import { describe, it, expect, vi, afterEach } from "vitest";
import { verifyWebhook, verifySignature } from "../src/instagram/webhook.js";
import { createHmac } from "node:crypto";

// Mock Redis and BullMQ so tests don't require running infrastructure
vi.mock("ioredis", () => {
  const RedisMock = vi.fn(() => ({
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue("OK"),
    quit: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
    on: vi.fn(),
  }));
  return { default: RedisMock, Redis: RedisMock };
});

vi.mock("bullmq", () => {
  const QueueMock = vi.fn(() => ({
    add: vi.fn().mockResolvedValue({ id: "job-1" }),
    close: vi.fn().mockResolvedValue(undefined),
  }));
  return { Queue: QueueMock };
});

describe("verifyWebhook", () => {
  it("returns challenge on valid mode and token", () => {
    const result = verifyWebhook("subscribe", "mytoken", "abc123", "mytoken");
    expect(result).toBe("abc123");
  });

  it("returns null on invalid token", () => {
    const result = verifyWebhook("subscribe", "wrongtoken", "abc123", "mytoken");
    expect(result).toBeNull();
  });

  it("returns null on wrong mode", () => {
    const result = verifyWebhook("unsubscribe", "mytoken", "abc123", "mytoken");
    expect(result).toBeNull();
  });

  it("returns null when both mode and token are wrong", () => {
    const result = verifyWebhook("bad", "bad", "abc123", "mytoken");
    expect(result).toBeNull();
  });
});

describe("verifySignature", () => {
  const secret = "test-secret";
  const payload = JSON.stringify({ entry: [] });

  it("validates correct HMAC signature", () => {
    const hash = createHmac("sha256", secret).update(payload).digest("hex");
    const sig = `sha256=${hash}`;
    expect(verifySignature(payload, sig, secret)).toBe(true);
  });

  it("rejects wrong signature", () => {
    expect(verifySignature(payload, "sha256=wronghash", secret)).toBe(false);
  });

  it("rejects signature with wrong prefix", () => {
    const hash = createHmac("sha256", secret).update(payload).digest("hex");
    expect(verifySignature(payload, `sha1=${hash}`, secret)).toBe(false);
  });
});

describe("GET /webhook/instagram", () => {
  it("returns challenge on valid verify_token", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request(
      "/webhook/instagram?hub.mode=subscribe&hub.verify_token=phoenix-v2-verify&hub.challenge=testchallenge"
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("testchallenge");
  });

  it("returns 403 on bad token", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request(
      "/webhook/instagram?hub.mode=subscribe&hub.verify_token=badtoken&hub.challenge=testchallenge"
    );
    expect(res.status).toBe(403);
  });
});

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("POST /webhook/instagram — brand routing", () => {
  const validPayload = {
    entry: [
      {
        id: "17841462348276269",
        changes: [
          {
            value: {
              id: "comment-001",
              from: { id: "user-001" },
              text: "Narxi qancha?",
              media: { id: "media-001" },
              created_time: "2026-04-07T12:00:00Z",
            },
          },
        ],
      },
    ],
  };

  it("resolves brand from Instagram account ID and enqueues", async () => {
    globalThis.fetch = vi.fn(async (url: string | Request) => {
      const u = typeof url === "string" ? url : url.url;
      if (u.includes("/api/channels/resolve")) {
        return new Response(JSON.stringify({ brandSlug: "wolteruz" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/webhook/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.queued).toBe(true);
  });

  it("sends to DLQ when brand cannot be resolved", async () => {
    let dlqCalled = false;
    globalThis.fetch = vi.fn(async (url: string | Request) => {
      const u = typeof url === "string" ? url : url.url;
      if (u.includes("/api/channels/resolve")) {
        return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
      }
      if (u.includes("/api/dlq")) {
        dlqCalled = true;
        return new Response(JSON.stringify({ id: "dlq-1" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (u.includes("/telegram/alert")) {
        return new Response(JSON.stringify({ sent: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/webhook/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.queued).toBe(false);
    expect(body.reason).toBe("unrouted");
    expect(dlqCalled).toBe(true);
  });
});

describe("POST /webhook/instagram — DM routing", () => {
  const dmPayload = {
    entry: [{
      id: "17841462348276269",
      messaging: [{
        sender: { id: "user-dm-001" },
        recipient: { id: "17841462348276269" },
        timestamp: 1775588000,
        message: { mid: "msg-dm-001", text: "Narxi qancha?" },
      }],
    }],
  };

  it("routes DM webhook to dm-inbound queue", async () => {
    globalThis.fetch = vi.fn(async (url: string | Request) => {
      const u = typeof url === "string" ? url : url.url;
      if (u.includes("/api/channels/resolve")) {
        return new Response(JSON.stringify({ brandSlug: "wolteruz" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/webhook/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dmPayload),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.queued).toBe(true);
    expect(body.channel).toBe("dm");
  });

  it("routes DM to DLQ when brand not found", async () => {
    let dlqCalled = false;
    globalThis.fetch = vi.fn(async (url: string | Request) => {
      const u = typeof url === "string" ? url : url.url;
      if (u.includes("/api/channels/resolve")) {
        return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
      }
      if (u.includes("/api/dlq")) {
        dlqCalled = true;
        return new Response(JSON.stringify({ id: "dlq-1" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (u.includes("/telegram/alert")) {
        return new Response(JSON.stringify({ sent: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/webhook/instagram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dmPayload),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.reason).toBe("unrouted");
    expect(dlqCalled).toBe(true);
  });
});
