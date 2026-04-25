import type { IntentType } from "@phoenix/contracts";
import { scoreSentiment, type SentimentResult } from "./sentiment.js";
import { scorePurchaseIntent, type PurchaseIntentResult } from "./purchase-intent.js";

export interface ClassifyResult {
  intent: IntentType;
  confidence: number;
  isCommercial: boolean;
  needsDm: boolean;
  reasoning: string;
  sentiment: SentimentResult;
  purchaseIntent: PurchaseIntentResult;
}

export function classify(text: string, brandId: string): ClassifyResult {
  const lower = text.toLowerCase().trim();
  const sentiment = scoreSentiment(text);

  // Keyword-based rules (ordered by priority)
  const rules: Array<{
    pattern: RegExp;
    intent: IntentType;
    commercial: boolean;
    dm: boolean;
  }> = [
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /narx|qancha|necha|nech?a\s*so'm|nech?a\s*dollar/,
      intent: "price_inquiry",
      commercial: true,
      dm: true,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /bor(mi)?|mavjud|qolgan|sotuvda/,
      intent: "product_inquiry",
      commercial: true,
      dm: true,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /spam|reklama|bot|fake/,
      intent: "spam",
      commercial: false,
      dm: false,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /yomon|shikoyat|norozilik|qaytaring|xato/,
      intent: "complaint",
      commercial: false,
      dm: false,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /yaxshi|zo'r|ajoyib|super|barakalla|rahmat/,
      intent: "positive_feedback",
      commercial: false,
      dm: false,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /😂|🤣|haha|hihi|lol|kulgili/,
      intent: "humor",
      commercial: false,
      dm: false,
    },
    {
      // FIX(review): Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /\?|nima|qanday|qayer|qachon|kim/,
      intent: "general_question",
      commercial: false,
      dm: false,
    },
    {
      // FIX(review): /@\w+/ caught emails → negative lookbehind + moved below general_question.
      // Removed /i flag — input is pre-lowercased via `text.toLowerCase()`.
      pattern: /(?<!\S)@\w+/,
      intent: "tag_mention",
      commercial: false,
      dm: false,
    },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(lower)) {
      return {
        intent: rule.intent,
        confidence: 0.85,
        isCommercial: rule.commercial,
        needsDm: rule.dm,
        reasoning: `Matched rule: ${rule.intent}`,
        sentiment,
        purchaseIntent: scorePurchaseIntent(text, rule.intent),
      };
    }
  }

  // Toxic detection (simple)
  const toxicWords = ["axmoq", "tentak", "nodon", "jinni"];
  if (toxicWords.some((w) => lower.includes(w))) {
    return {
      intent: "toxic",
      confidence: 0.9,
      isCommercial: false,
      needsDm: false,
      reasoning: "Toxic language detected",
      sentiment,
      purchaseIntent: scorePurchaseIntent(text, "toxic"),
    };
  }

  return {
    intent: "ambiguous",
    confidence: 0.5,
    isCommercial: false,
    needsDm: false,
    reasoning: "No clear intent match",
    sentiment,
    purchaseIntent: scorePurchaseIntent(text, "ambiguous"),
  };
}
