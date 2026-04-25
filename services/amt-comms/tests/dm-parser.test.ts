import { describe, it, expect } from "vitest";
import { parseDm } from "../src/instagram/dm-parser.js";

describe("parseDm", () => {
  it("parses a valid DM webhook payload", () => {
    const payload = {
      entry: [{
        id: "17841462348276269",
        messaging: [{
          sender: { id: "user-123" },
          recipient: { id: "17841462348276269" },
          timestamp: 1775588000,
          message: { mid: "msg-001", text: "Narxi qancha?" },
        }],
      }],
    };
    const result = parseDm(payload);
    expect(result).toEqual({
      messageId: "msg-001",
      userId: "user-123",
      recipientId: "17841462348276269",
      text: "Narxi qancha?",
      timestamp: "1775588000",
    });
  });

  it("returns null for comment webhook (no messaging field)", () => {
    const payload = {
      entry: [{
        id: "17841462348276269",
        changes: [{ value: { id: "c1", from: { id: "u1" }, text: "hi" } }],
      }],
    };
    expect(parseDm(payload)).toBeNull();
  });

  it("returns null for empty messaging array", () => {
    const payload = { entry: [{ id: "123", messaging: [] }] };
    expect(parseDm(payload)).toBeNull();
  });

  it("returns null for delivery/read receipts (no message field)", () => {
    const payload = {
      entry: [{
        id: "123",
        messaging: [{
          sender: { id: "user-123" },
          recipient: { id: "123" },
          timestamp: 1775588000,
          delivery: { mids: ["msg-001"] },
        }],
      }],
    };
    expect(parseDm(payload)).toBeNull();
  });

  it("normalizes text whitespace", () => {
    const payload = {
      entry: [{
        id: "123",
        messaging: [{
          sender: { id: "u1" },
          recipient: { id: "123" },
          timestamp: 1775588000,
          message: { mid: "m1", text: "  salom   dunyo  " },
        }],
      }],
    };
    const result = parseDm(payload);
    expect(result?.text).toBe("salom dunyo");
  });
});
