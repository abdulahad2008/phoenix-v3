import { detectPii } from "./pii-filter.js";

export interface GuardCheck {
  priceError: boolean;
  piiLeak: boolean;
  forbiddenWord: boolean;
  excessivePromise: boolean;
  sensitiveTopic: boolean;
  aggressiveSales: boolean;
  discountExceeded: boolean;
  duplicateReply: boolean;
  internalLeak: boolean;
}

export interface GuardResult {
  approved: boolean;
  checks: GuardCheck;
  blockedReason: string | null;
}

export interface GuardInput {
  replyText: string;
  originalComment: string;
  intent: string;
  brandId: string;
  maxDiscount?: number; // default 30
}

// Ordered list of check keys — first failure becomes blockedReason
const CHECK_ORDER: (keyof GuardCheck)[] = [
  "priceError",
  "piiLeak",
  "forbiddenWord",
  "excessivePromise",
  "sensitiveTopic",
  "aggressiveSales",
  "discountExceeded",
  "duplicateReply",
  "internalLeak",
];

const FORBIDDEN_WORDS = [
  "chatplace",
  "manychat",
  "flowgent",
  "prezident",
  "islom",
  "xristian",
];

const EXCESSIVE_PROMISE_PATTERNS = [
  /100%/,
  /kafolatlaymiz/i,
  /albatta/i,
  /har doim/i,
  /hech qachon/i,
];

const SENSITIVE_TOPIC_PATTERNS = [
  /siyosat/i,
  /\bdin\b/i,
  /millat/i,
  /\birq\b/i,
  /\bjins\b/i,
];

const AGGRESSIVE_SALES_PATTERNS = [
  /hoziroq/i,
  /faqat bugun/i,
  /oxirgi imkoniyat/i,
  /shoshiling/i,
];

// FIX(review): any price mention blocked → only block specific numeric prices with currency
// Price patterns: "50000 so'm", "$100", "100$", "50 000 so'm" — requires a specific number
const PRICE_PATTERN = /\d[\d\s.,]*\d\s*so['']?m|\$\s*\d[\d\s.,]*\d|\d[\d\s.,]*\d\s*\$/i;

// Discount pattern: extract percentage value, e.g. "50%"
const DISCOUNT_PATTERN = /(\d+)\s*%/g;

function checkPriceError(text: string): boolean {
  // FIX(review): flag only replies containing a specific numeric price with currency indicator
  return PRICE_PATTERN.test(text);
}

function checkPiiLeak(text: string): boolean {
  return detectPii(text).hasPii;
}

function checkForbiddenWord(text: string): boolean {
  const lower = text.toLowerCase();
  return FORBIDDEN_WORDS.some((word) => lower.includes(word));
}

function checkExcessivePromise(text: string): boolean {
  return EXCESSIVE_PROMISE_PATTERNS.some((p) => p.test(text));
}

function checkSensitiveTopic(text: string): boolean {
  return SENSITIVE_TOPIC_PATTERNS.some((p) => p.test(text));
}

function checkAggressiveSales(text: string): boolean {
  return AGGRESSIVE_SALES_PATTERNS.some((p) => p.test(text));
}

function checkDiscountExceeded(text: string, maxDiscount: number): boolean {
  const matches = [...text.matchAll(DISCOUNT_PATTERN)];
  if (matches.length === 0) return false;
  return matches.some((m) => Number(m[1]) > maxDiscount);
}

// --- Duplicate reply detection ---

const recentReplies = new Map<number, number>();

export function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // Convert to 32bit integer
  }
  return hash;
}

function checkDuplicateReply(text: string): boolean {
  const normalized = text.toLowerCase().trim();
  if (normalized.length < 10) return false; // Too short to be meaningful duplicate

  const hash = simpleHash(normalized);
  if (recentReplies.has(hash)) {
    return true;
  }
  recentReplies.set(hash, Date.now());
  // Cleanup old entries (keep last 5 minutes)
  for (const [key, time] of recentReplies) {
    if (Date.now() - time > 5 * 60 * 1000) recentReplies.delete(key);
  }
  return false;
}

/** Exported for testing — clears the in-memory duplicate cache */
export function clearRecentReplies(): void {
  recentReplies.clear();
}

// --- Internal data leak filter ---

const INTERNAL_LEAK_PATTERNS = [
  /trace[_-]?id\s*[:=]\s*\w+/i,          // trace_id: xxx
  /span[_-]?id\s*[:=]\s*\w+/i,            // span_id: xxx
  /\b(claude|gpt|llama|gemini|mistral)\b.*\b(model|api)\b/i, // model names
  /http:\/\/(?:amt-|phoenix-|localhost)/i,  // internal URLs
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, // UUIDs (likely internal IDs)
  /openrouter|anthropic|openai/i,           // API provider names
  /\bapi[_-]?key\b/i,                       // API key references
  /\btoken\b.*\b(expired|invalid|secret)\b/i, // Token references
];

function checkInternalLeak(text: string): boolean {
  return INTERNAL_LEAK_PATTERNS.some((p) => p.test(text));
}

export function checkGuard(input: GuardInput): GuardResult {
  const { replyText, maxDiscount = 30 } = input;

  const checks: GuardCheck = {
    priceError: checkPriceError(replyText),
    piiLeak: checkPiiLeak(replyText),
    forbiddenWord: checkForbiddenWord(replyText),
    excessivePromise: checkExcessivePromise(replyText),
    sensitiveTopic: checkSensitiveTopic(replyText),
    aggressiveSales: checkAggressiveSales(replyText),
    discountExceeded: checkDiscountExceeded(replyText, maxDiscount),
    duplicateReply: checkDuplicateReply(replyText),
    internalLeak: checkInternalLeak(replyText),
  };

  const firstFailed = CHECK_ORDER.find((key) => checks[key]) ?? null;
  const approved = firstFailed === null;

  return {
    approved,
    checks,
    blockedReason: firstFailed,
  };
}
