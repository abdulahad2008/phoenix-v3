import { describe, it, expect } from "vitest";
import { parseComment, normalizeText } from "../src/instagram/comment-parser.js";

const validPayload = {
  entry: [
    {
      changes: [
        {
          value: {
            id: "comment-123",
            from: { id: "user-456" },
            text: "  Hello world  ",
            media: { id: "media-789" },
            created_time: "2026-04-04T10:00:00Z",
          },
        },
      ],
    },
  ],
};

describe("parseComment", () => {
  it("parses a valid Meta webhook payload", () => {
    const result = parseComment(validPayload);
    expect(result).not.toBeNull();
    expect(result?.commentId).toBe("comment-123");
    expect(result?.userId).toBe("user-456");
    expect(result?.text).toBe("Hello world");
    expect(result?.mediaId).toBe("media-789");
    expect(result?.timestamp).toBe("2026-04-04T10:00:00Z");
  });

  it("returns null for empty payload", () => {
    expect(parseComment({})).toBeNull();
    expect(parseComment(null)).toBeNull();
    expect(parseComment(undefined)).toBeNull();
  });

  it("returns null when entry is empty array", () => {
    expect(parseComment({ entry: [] })).toBeNull();
  });

  it("handles missing fields gracefully with empty strings", () => {
    const partial = {
      entry: [{ changes: [{ value: { text: "hi" } }] }],
    };
    const result = parseComment(partial);
    expect(result).not.toBeNull();
    expect(result?.commentId).toBe("");
    expect(result?.userId).toBe("");
    expect(result?.mediaId).toBe("");
    expect(result?.text).toBe("hi");
  });

  it("collapses whitespace in text field", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                id: "c1",
                from: { id: "u1" },
                text: "  hello   world  ",
                media: { id: "m1" },
                created_time: "2026-04-04T10:00:00Z",
              },
            },
          ],
        },
      ],
    };
    const result = parseComment(payload);
    expect(result?.text).toBe("hello world");
  });
});

describe("normalizeText", () => {
  it("trims leading and trailing whitespace", () => {
    expect(normalizeText("  hello  ")).toBe("hello");
  });

  it("collapses internal whitespace to single space", () => {
    expect(normalizeText("hello   world")).toBe("hello world");
  });

  it("handles unicode normalization (NFC)", () => {
    // Combining characters should be composed
    const decomposed = "caf\u0065\u0301"; // café with combining accent
    const composed = "caf\u00e9";         // café precomposed
    expect(normalizeText(decomposed)).toBe(composed);
  });

  it("handles empty string", () => {
    expect(normalizeText("")).toBe("");
  });

  it("handles tabs and newlines as whitespace", () => {
    expect(normalizeText("hello\t\nworld")).toBe("hello world");
  });
});
