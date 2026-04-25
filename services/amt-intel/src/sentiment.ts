// ---------------------------------------------------------------------------
// Uzbek Sentiment Keyword Scorer
// Enterprise-grade keyword-based sentiment analysis for Uzbek, Russian, and
// emoji content. Designed for the Phoenix V2 amt-intel service.
// ---------------------------------------------------------------------------

export interface SentimentResult {
  score: number; // -1.0 to +1.0
  label: "positive" | "negative" | "neutral";
  confidence: number; // 0.0 to 1.0
}

// ── Word lists with weights ────────────────────────────────────────────────

interface WeightedTerm {
  term: string;
  weight: number;
}

const POSITIVE_TERMS: WeightedTerm[] = [
  // Uzbek positive
  { term: "yaxshi", weight: 0.4 },
  { term: "zo'r", weight: 0.5 },
  { term: "ajoyib", weight: 0.5 },
  { term: "super", weight: 0.4 },
  { term: "barakalla", weight: 0.5 },
  { term: "rahmat", weight: 0.4 },
  { term: "chiroyli", weight: 0.4 },
  { term: "a'lo", weight: 0.5 },
  { term: "mukammal", weight: 0.5 },
  { term: "qoyil", weight: 0.5 },
  { term: "maroqli", weight: 0.4 },
  { term: "sevaman", weight: 0.4 },
  { term: "juda yaxshi", weight: 0.6 },
  { term: "gap yo'q", weight: 0.5 },
  { term: "hayratda", weight: 0.4 },
  { term: "tavsiya", weight: 0.3 },
  { term: "qulay", weight: 0.3 },
  { term: "sifatli", weight: 0.4 },
  { term: "tez", weight: 0.3 },
  { term: "professional", weight: 0.4 },
  // Russian positive
  { term: "спасибо", weight: 0.4 },
  { term: "отлично", weight: 0.5 },
  { term: "хорошо", weight: 0.4 },
];

const NEGATIVE_TERMS: WeightedTerm[] = [
  // Uzbek negative
  { term: "yomon", weight: -0.5 },
  { term: "shikoyat", weight: -0.4 },
  { term: "norozilik", weight: -0.5 },
  { term: "qaytaring", weight: -0.4 },
  { term: "xato", weight: -0.4 },
  { term: "buzuq", weight: -0.5 },
  { term: "past sifat", weight: -0.5 },
  { term: "qimmat", weight: -0.4 },
  { term: "sekin", weight: -0.3 },
  { term: "javob bermaydi", weight: -0.4 },
  { term: "aldash", weight: -0.5 },
  { term: "uyat", weight: -0.4 },
  { term: "ishlamayapti", weight: -0.5 },
  { term: "muammo", weight: -0.4 },
  { term: "nosoz", weight: -0.4 },
  { term: "ko'ngilsiz", weight: -0.4 },
  { term: "afsuski", weight: -0.3 },
  { term: "achinarli", weight: -0.4 },
  { term: "dahshat", weight: -0.5 },
  { term: "yoqmadi", weight: -0.5 },
  // Russian negative
  { term: "плохо", weight: -0.5 },
  { term: "ужасно", weight: -0.6 },
];

const TOXIC_TERMS: WeightedTerm[] = [
  { term: "axmoq", weight: -0.8 },
  { term: "tentak", weight: -0.8 },
  { term: "nodon", weight: -0.7 },
  { term: "jinni", weight: -0.7 },
  { term: "ahmoq", weight: -0.8 },
];

// ── Emoji maps ─────────────────────────────────────────────────────────────

const POSITIVE_EMOJIS: Record<string, number> = {
  "😍": 0.5,
  "🔥": 0.4,
  "❤️": 0.5,
  "👍": 0.4,
  "😊": 0.4,
  "🙏": 0.3,
  "💯": 0.5,
  "✅": 0.4,
  "🎉": 0.5,
  "💪": 0.4,
  "😄": 0.4,
  "🥰": 0.5,
  "👏": 0.4,
  "⭐": 0.4,
};

const NEGATIVE_EMOJIS: Record<string, number> = {
  "😡": -0.5,
  "👎": -0.5,
  "😤": -0.4,
  "💔": -0.4,
  "😢": -0.4,
  "😭": -0.5,
  "🤮": -0.6,
  "❌": -0.4,
  "😠": -0.5,
  "🚫": -0.4,
};

// ── Helpers ────────────────────────────────────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Scan text for phrase/word matches and accumulate score.
 * Multi-word phrases are checked first (longest-match-first).
 */
function matchTerms(
  lower: string,
  terms: WeightedTerm[]
): { totalWeight: number; matchCount: number } {
  let totalWeight = 0;
  let matchCount = 0;

  // Sort by term length descending so multi-word phrases match first
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);

  for (const { term, weight } of sorted) {
    // Use word-boundary-aware matching for single words,
    // simple includes for multi-word phrases
    let found = false;
    if (term.includes(" ")) {
      found = lower.includes(term);
    } else {
      // Match as whole word or surrounded by non-alpha chars
      const regex = new RegExp(`(?:^|[\\s,;.!?'"()\\[\\]])${escapeRegex(term)}(?:$|[\\s,;.!?'"()\\[\\]])`, "i");
      found = regex.test(` ${lower} `);
    }

    if (found) {
      totalWeight += weight;
      matchCount++;
    }
  }

  return { totalWeight, matchCount };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchEmojis(
  text: string,
  emojiMap: Record<string, number>
): { totalWeight: number; matchCount: number } {
  let totalWeight = 0;
  let matchCount = 0;

  for (const [emoji, weight] of Object.entries(emojiMap)) {
    // Count occurrences
    const segments = text.split(emoji);
    const count = segments.length - 1;
    if (count > 0) {
      totalWeight += weight * count;
      matchCount += count;
    }
  }

  return { totalWeight, matchCount };
}

// ── Main scorer ────────────────────────────────────────────────────────────

export function scoreSentiment(text: string): SentimentResult {
  if (!text || text.trim().length === 0) {
    return { score: 0, label: "neutral", confidence: 0.2 };
  }

  const lower = text.toLowerCase();

  // Accumulate scores from all sources
  const pos = matchTerms(lower, POSITIVE_TERMS);
  const neg = matchTerms(lower, NEGATIVE_TERMS);
  const tox = matchTerms(lower, TOXIC_TERMS);
  const emoPos = matchEmojis(text, POSITIVE_EMOJIS);
  const emoNeg = matchEmojis(text, NEGATIVE_EMOJIS);

  const rawScore =
    pos.totalWeight +
    neg.totalWeight +
    tox.totalWeight +
    emoPos.totalWeight +
    emoNeg.totalWeight;

  const totalMatches =
    pos.matchCount +
    neg.matchCount +
    tox.matchCount +
    emoPos.matchCount +
    emoNeg.matchCount;

  const score = clamp(rawScore, -1.0, 1.0);

  // Determine label
  let label: "positive" | "negative" | "neutral";
  if (score > 0.3) {
    label = "positive";
  } else if (score < -0.3) {
    label = "negative";
  } else {
    label = "neutral";
  }

  // Confidence: scales with match count
  // 0 matches → 0.2 (base), 1 → 0.4, 2 → 0.55, 3 → 0.65, 4+ → 0.7+
  const confidence =
    totalMatches === 0
      ? 0.2
      : clamp(0.3 + totalMatches * 0.15, 0.3, 1.0);

  return { score, label, confidence };
}
