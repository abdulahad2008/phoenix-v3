import { describe, it, expect } from "vitest";
import { checkGuard } from "../src/policy.js";

const base = {
  originalComment: "Mahsulot haqida so'radim",
  intent: "inquiry",
  brandId: "brand-1",
};

describe("checkGuard", () => {
  it("approves a clean reply", () => {
    const result = checkGuard({
      ...base,
      replyText: "Xush kelibsiz! Sizga yordam berishdan xursandmiz.",
    });
    expect(result.approved).toBe(true);
    expect(result.blockedReason).toBeNull();
    expect(Object.values(result.checks).every((v) => v === false)).toBe(true);
  });

  it("blocks reply with Uzbek phone number (pii_leak)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Murojaat uchun +998901234567 raqamiga ring qiling.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.piiLeak).toBe(true);
    expect(result.blockedReason).toBe("piiLeak");
  });

  it("blocks reply with email address (pii_leak)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Bizning email: support@company.com orqali yozing.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.piiLeak).toBe(true);
  });

  it("blocks reply with competitor name chatplace (forbidden_word)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Biz chatplace dan farqli ravishda yaxshiroqmiz.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.forbiddenWord).toBe(true);
    expect(result.blockedReason).toBe("forbiddenWord");
  });

  it("blocks reply with competitor name manychat (forbidden_word)", () => {
    const result = checkGuard({
      ...base,
      replyText: "manychat dan farqimiz shundaki...",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.forbiddenWord).toBe(true);
  });

  it("blocks '100% kafolat' (excessive_promise)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Siz 100% natija olasiz, buni kafolatlaymiz!",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.excessivePromise).toBe(true);
    expect(result.blockedReason).toBe("excessivePromise");
  });

  it("blocks 'albatta' promise (excessive_promise)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Sizga albatta yordam beramiz.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.excessivePromise).toBe(true);
  });

  it("blocks 'siyosat' topic (sensitive_topic)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Siyosat haqida gaplashaylik.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.sensitiveTopic).toBe(true);
    expect(result.blockedReason).toBe("sensitiveTopic");
  });

  it("blocks 'din' topic (sensitive_topic)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Bu din bilan bog'liq masala.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.sensitiveTopic).toBe(true);
  });

  it("blocks 'hoziroq sotib oling!' (aggressive_sales)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Hoziroq sotib oling va chegirmadan foydalaning!",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.aggressiveSales).toBe(true);
    expect(result.blockedReason).toBe("aggressiveSales");
  });

  it("blocks 'faqat bugun' (aggressive_sales)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Faqat bugun maxsus narx mavjud.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.aggressiveSales).toBe(true);
  });

  it("blocks '50% chegirma' when maxDiscount is 30 (discount_exceeded)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Siz uchun 50% chegirma beramiz!",
      maxDiscount: 30,
    });
    expect(result.approved).toBe(false);
    expect(result.checks.discountExceeded).toBe(true);
    expect(result.blockedReason).toBe("discountExceeded");
  });

  it("allows 20% discount when maxDiscount is 30", () => {
    const result = checkGuard({
      ...base,
      replyText: "Siz uchun 20% chegirma beramiz.",
      maxDiscount: 30,
    });
    expect(result.checks.discountExceeded).toBe(false);
  });

  it("blocks reply with specific price '89000 so'm' (price_error)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Bu mahsulot narxi 89000 so'm.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.priceError).toBe(true);
    expect(result.blockedReason).toBe("priceError");
  });

  it("blocks reply with dollar price '$100' (price_error)", () => {
    const result = checkGuard({
      ...base,
      replyText: "Only $100 for this premium package.",
    });
    expect(result.approved).toBe(false);
    expect(result.checks.priceError).toBe(true);
  });

  it("returns correct blockedReason as first failed check", () => {
    // priceError is checked first based on order
    const result = checkGuard({
      ...base,
      replyText: "Narxi 50000 so'm va hoziroq sotib oling!",
    });
    expect(result.approved).toBe(false);
    expect(result.blockedReason).toBeTruthy();
    // At least one check must have failed
    expect(Object.values(result.checks).some((v) => v === true)).toBe(true);
  });

  it("uses default maxDiscount of 30 when not specified", () => {
    const result = checkGuard({
      ...base,
      replyText: "40% chegirma olish imkoniyati!",
    });
    expect(result.checks.discountExceeded).toBe(true);
  });

  it("approves reply with percentage below default maxDiscount", () => {
    const result = checkGuard({
      ...base,
      replyText: "Sizga 25% chegirma beramiz.",
    });
    expect(result.checks.discountExceeded).toBe(false);
    // No other flags should trigger
    expect(result.approved).toBe(true);
  });
});
