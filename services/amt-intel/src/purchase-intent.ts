/**
 * Purchase Intent Scorer
 *
 * Scores how likely a customer message indicates purchase intent (0.0 to 1.0).
 * Supports Uzbek (Latin), Uzbek (Cyrillic), and Russian keywords.
 */

export interface PurchaseIntentResult {
  score: number;     // 0.0 (no intent) to 1.0 (definite buyer)
  signals: string[]; // matched signal descriptions
}

/** Explicit buy keywords — strong signal, +0.3 each */
const EXPLICIT_BUY_KEYWORDS: string[] = [
  "buyurtma",
  "zakaz",
  "olmoqchiman",
  "sotib olaman",
  "xarid",
  "olib beraman",
  "olib bering",
  "jo'natib bering",
  "yetkazib bering",
  "to'lov",
  "bermoqchiman",
  "заказать",
  "купить",
  "хочу купить",
];

/** Payment method keywords — strong signal, +0.25 each */
const PAYMENT_KEYWORDS: string[] = [
  "karta",
  "click",
  "payme",
  "uzum",
  "naqd",
  "cash",
  "оплата",
];

/** Interest/inquiry keywords — medium signal, +0.15 each */
const INTEREST_KEYWORDS: string[] = [
  "narx",
  "qancha",
  "necha",
  "chegirma",
  "skidka",
  "aksiya",
  "bor",
  "mavjud",
  "qolgan",
  "rang",
  "razmer",
  "o'lcham",
  "yetkazish",
  "yetkazib",
  "dostavka",
  "garantiya",
  "сколько",
  "цена",
  "есть",
  "размер",
];

/** Intent label → base score mapping */
const INTENT_BASE_SCORES: Record<string, number> = {
  price_inquiry: 0.5,
  product_inquiry: 0.4,
  positive_feedback: 0.2,
  general_question: 0.1,
  complaint: 0.05,
  humor: 0.05,
  tag_mention: 0.05,
  ambiguous: 0.1,
  spam: 0,
  toxic: 0,
};

/** Intents that always return zero — no purchase intent possible */
const ZERO_INTENTS = new Set(["spam", "toxic"]);

export function scorePurchaseIntent(text: string, intent: string): PurchaseIntentResult {
  // Hard override for spam/toxic
  if (ZERO_INTENTS.has(intent)) {
    return { score: 0, signals: [] };
  }

  const signals: string[] = [];
  const lowerText = text.toLowerCase();

  // Start with intent base score
  let score = INTENT_BASE_SCORES[intent] ?? 0.1;
  if (score > 0) {
    signals.push(`intent:${intent} (base ${score})`);
  }

  // Match explicit buy keywords
  for (const kw of EXPLICIT_BUY_KEYWORDS) {
    if (lowerText.includes(kw)) {
      score += 0.3;
      signals.push(`buy_keyword:${kw}`);
    }
  }

  // Match payment keywords
  for (const kw of PAYMENT_KEYWORDS) {
    if (lowerText.includes(kw)) {
      score += 0.25;
      signals.push(`payment_keyword:${kw}`);
    }
  }

  // Match interest keywords
  for (const kw of INTEREST_KEYWORDS) {
    if (lowerText.includes(kw)) {
      score += 0.15;
      signals.push(`interest_keyword:${kw}`);
    }
  }

  // Clamp to [0, 1]
  score = Math.max(0, Math.min(1, score));

  return { score, signals };
}
