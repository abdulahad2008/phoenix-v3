import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendAlert, getTelegramConfig } from "../src/telegram/alert-bot.js";
import { parseCommand, handleBotMessage } from "../src/telegram/brand-bot.js";

// --- sendAlert tests ---

describe("sendAlert", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("formats critical message with red emoji", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "critical", title: "DB Down", message: "Database unreachable", timestamp: "2026-04-04T00:00:00.000Z" },
      { botToken: "abc", chatId: "123" }
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.text).toContain("🔴");
    expect(body.text).toContain("*DB Down*");
    expect(body.text).toContain("Database unreachable");
  });

  it("formats warning message with yellow emoji", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "warning", title: "High CPU", message: "CPU at 90%", timestamp: "2026-04-04T00:00:00.000Z" },
      { botToken: "abc", chatId: "123" }
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.text).toContain("🟡");
  });

  it("formats info message with green emoji", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "info", title: "Deploy OK", message: "v2.0 deployed", timestamp: "2026-04-04T00:00:00.000Z" },
      { botToken: "abc", chatId: "123" }
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.text).toContain("🟢");
  });

  it("includes brandId in message when provided", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "info", title: "Test", message: "msg", brandId: "brand-42", timestamp: "2026-04-04T00:00:00.000Z" },
      { botToken: "abc", chatId: "123" }
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.text).toContain("Brand: brand-42");
  });

  it("omits brandId line when not provided", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "info", title: "Test", message: "msg", timestamp: "2026-04-04T00:00:00.000Z" },
      { botToken: "abc", chatId: "123" }
    );

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.text).not.toContain("Brand:");
  });

  it("returns true when fetch succeeds (ok: true)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const result = await sendAlert(
      { severity: "info", title: "T", message: "M" },
      { botToken: "tok", chatId: "cid" }
    );
    expect(result).toBe(true);
  });

  it("returns false when fetch returns ok: false", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const result = await sendAlert(
      { severity: "info", title: "T", message: "M" },
      { botToken: "tok", chatId: "cid" }
    );
    expect(result).toBe(false);
  });

  it("returns false when fetch throws", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));
    const result = await sendAlert(
      { severity: "critical", title: "T", message: "M" },
      { botToken: "tok", chatId: "cid" }
    );
    expect(result).toBe(false);
  });

  it("uses correct Telegram API URL with botToken", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await sendAlert(
      { severity: "info", title: "T", message: "M" },
      { botToken: "mytoken123", chatId: "chat99" }
    );

    expect(mockFetch.mock.calls[0][0]).toContain("bot mytoken123".replace(" ", ""));
    expect(mockFetch.mock.calls[0][0]).toContain("sendMessage");
  });
});

// --- parseCommand tests ---

describe("parseCommand", () => {
  it("parses /stats with no args", () => {
    const result = parseCommand("/stats");
    expect(result).toEqual({ command: "/stats", args: [] });
  });

  it("parses /approve with an id arg", () => {
    const result = parseCommand("/approve 123");
    expect(result).toEqual({ command: "/approve", args: ["123"] });
  });

  it("parses /reject with an id arg", () => {
    const result = parseCommand("/reject 456");
    expect(result).toEqual({ command: "/reject", args: ["456"] });
  });

  it("returns null for plain text (non-command)", () => {
    expect(parseCommand("hello world")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(parseCommand("")).toBeNull();
  });

  it("handles extra whitespace between command and args", () => {
    const result = parseCommand("/approve   789");
    expect(result).toEqual({ command: "/approve", args: ["789"] });
  });
});

// --- handleBotMessage tests ---

describe("handleBotMessage", () => {
  it("returns stats response for /stats", async () => {
    const response = await handleBotMessage("/stats", "BrandX");
    expect(response).toContain("BrandX");
    expect(response).toContain("Kunlik Statistika");
  });

  it("returns help text for /help", async () => {
    const response = await handleBotMessage("/help", "BrandX");
    expect(response).toContain("Phoenix Bot Buyruqlari");
    expect(response).toContain("/stats");
    expect(response).toContain("/approve");
  });

  it("returns queue listing for /queue", async () => {
    const response = await handleBotMessage("/queue", "BrandX");
    expect(response).toContain("Kutayotgan javoblar");
  });

  it("returns cost info for /cost", async () => {
    const response = await handleBotMessage("/cost", "BrandX");
    expect(response).toContain("BrandX");
    expect(response).toContain("Oy xarajatlari");
  });

  it("returns approve confirmation when id is provided", async () => {
    const response = await handleBotMessage("/approve 42", "BrandX");
    expect(response).toContain("#42");
    expect(response).toContain("tasdiqlandi");
  });

  it("returns error for /approve without id", async () => {
    const response = await handleBotMessage("/approve", "BrandX");
    expect(response).toContain("ID kerak");
  });

  it("returns reject confirmation when id is provided", async () => {
    const response = await handleBotMessage("/reject 99", "BrandX");
    expect(response).toContain("#99");
    expect(response).toContain("rad etildi");
  });

  it("returns error for /reject without id", async () => {
    const response = await handleBotMessage("/reject", "BrandX");
    expect(response).toContain("ID kerak");
  });

  it("returns error message for unknown command", async () => {
    const response = await handleBotMessage("/unknown", "BrandX");
    expect(response).toContain("Noma'lum buyruq");
    expect(response).toContain("/unknown");
  });

  it("returns prompt to use / prefix for plain text", async () => {
    const response = await handleBotMessage("hello", "BrandX");
    expect(response).toContain("/");
    expect(response).toContain("/help");
  });
});

// --- POST /telegram/bot endpoint test ---

describe("POST /telegram/bot endpoint", () => {
  it("returns response from handleBotMessage via HTTP", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/telegram/bot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "/help", brandId: "TestBrand" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json() as { response: string };
    expect(json.response).toContain("Phoenix Bot Buyruqlari");
  });

  it("handles missing brandId gracefully", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/telegram/bot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "/stats" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json() as { response: string };
    expect(json.response).toContain("Kunlik Statistika");
  });
});
