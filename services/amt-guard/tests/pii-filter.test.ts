import { describe, it, expect } from "vitest";
import { detectPii } from "../src/pii-filter.js";

describe("detectPii", () => {
  it("detects Uzbek phone with +998 prefix", () => {
    const result = detectPii("Mening raqamim +998901234567");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("phone");
  });

  it("detects Uzbek phone without + prefix", () => {
    const result = detectPii("Call me at 998901234567");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("phone");
  });

  it("detects email address", () => {
    const result = detectPii("Email: test@example.com");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("email");
  });

  it("detects card number with spaces", () => {
    const result = detectPii("Kartam: 1234 5678 9012 3456");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("card");
  });

  it("detects card number with dashes", () => {
    const result = detectPii("Card: 1234-5678-9012-3456");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("card");
  });

  it("masks phone in text", () => {
    const result = detectPii("Call +998901234567 now");
    expect(result.masked).toBe("Call [PHONE] now");
    expect(result.masked).not.toContain("+998901234567");
  });

  it("masks email in text", () => {
    const result = detectPii("Send to test@example.com please");
    expect(result.masked).toBe("Send to [EMAIL] please");
  });

  it("masks card in text", () => {
    const result = detectPii("Pay with 1234 5678 9012 3456 today");
    expect(result.masked).toBe("Pay with [CARD] today");
  });

  it("returns false and empty types for clean text", () => {
    const result = detectPii("Mahsulot haqida ma'lumot bering");
    expect(result.hasPii).toBe(false);
    expect(result.types).toHaveLength(0);
    expect(result.masked).toBe("Mahsulot haqida ma'lumot bering");
  });

  it("handles multiple PII types in one text", () => {
    const result = detectPii(
      "Aloqa: +998901234567, email: user@test.uz, karta: 1234 5678 9012 3456"
    );
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("phone");
    expect(result.types).toContain("email");
    expect(result.types).toContain("card");
    expect(result.masked).not.toContain("+998901234567");
    expect(result.masked).not.toContain("user@test.uz");
    expect(result.masked).not.toContain("1234 5678 9012 3456");
  });

  it("detects card number without separator", () => {
    const result = detectPii("Karta raqami: 1234567890123456");
    expect(result.hasPii).toBe(true);
    expect(result.types).toContain("card");
  });
});
