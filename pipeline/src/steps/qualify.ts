import type { SalesStage, LeadTemperature } from "@phoenix/contracts";

// ─── Phone Extraction ────────────────────────────────────────────────────────

const PHONE_PATTERNS = [
  /\+?(998\d{9})/,
  /(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/,
];

export function extractPhone(text: string): string | null {
  const fullMatch = text.match(PHONE_PATTERNS[0]);
  if (fullMatch) {
    return `+${fullMatch[1]}`;
  }
  const spacedMatch = text.match(PHONE_PATTERNS[1]);
  if (spacedMatch) {
    const digits = spacedMatch[1] + spacedMatch[2] + spacedMatch[3] + spacedMatch[4];
    if (digits.length === 9) {
      return `+998${digits}`;
    }
  }
  return null;
}

// ─── Qualification ───────────────────────────────────────────────────────────

const QUALIFYING_INTENTS = new Set(["price_inquiry", "stock_check", "order_intent"]);
const DISQUALIFYING_INTENTS = new Set(["spam", "toxic", "humor"]);
const PURCHASE_INTENT_THRESHOLD = 0.5;

const EXPLICIT_BUY_KEYWORDS = [
  "buyurtma", "zakaz", "olmoqchiman", "sotib olaman",
  "xarid", "to'lov", "заказать", "купить", "хочу купить",
  "olib beraman", "olib bering",
];

export interface QualifyInput {
  intent: string;
  purchaseIntent: number;
  customerMessageCount: number;
  text: string;
  isGhosted: boolean;
}

export interface QualifyResult {
  qualified: boolean;
  reason: string;
}

export function checkQualification(input: QualifyInput): QualifyResult {
  if (DISQUALIFYING_INTENTS.has(input.intent)) {
    return { qualified: false, reason: `disqualified_intent:${input.intent}` };
  }
  if (input.isGhosted) {
    return { qualified: false, reason: "ghosted" };
  }
  if (QUALIFYING_INTENTS.has(input.intent)) {
    return { qualified: true, reason: `qualifying_intent:${input.intent}` };
  }
  if (input.purchaseIntent >= PURCHASE_INTENT_THRESHOLD) {
    return { qualified: true, reason: `high_purchase_intent:${input.purchaseIntent}` };
  }
  const lowerText = input.text.toLowerCase();
  for (const kw of EXPLICIT_BUY_KEYWORDS) {
    if (lowerText.includes(kw)) {
      return { qualified: true, reason: `explicit_buy_keyword:${kw}` };
    }
  }
  return { qualified: false, reason: "no_qualifying_signal" };
}

// ─── Temperature ─────────────────────────────────────────────────────────────

export interface TemperatureInput {
  hasPhone: boolean;
  purchaseIntent: number;
  customerMessageCount: number;
  hasObjection: boolean;
}

export function determineTemperature(input: TemperatureInput): LeadTemperature {
  if (input.hasPhone) return "ready";
  if (input.purchaseIntent > 0.8) return "hot";
  if (input.customerMessageCount >= 2 && input.purchaseIntent >= 0.3) return "warm";
  return "cold";
}

// ─── Sales Stage ─────────────────────────────────────────────────────────────

export interface StageInput {
  hasPhone: boolean;
  purchaseIntent: number;
  botSentProductInfo: boolean;
  hasObjection: boolean;
  isEscalated: boolean;
}

export function determineSalesStage(input: StageInput): SalesStage {
  if (input.isEscalated) return "escalated";
  if (input.hasPhone) return "ready";
  if (input.purchaseIntent > 0.8) return "closing";
  if (input.hasObjection && input.botSentProductInfo) return "objection_handling";
  if (input.botSentProductInfo) return "offering";
  return "qualifying";
}
