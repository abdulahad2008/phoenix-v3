export interface ScoreInput {
  replyText: string;
  commentText: string;
  intent: string;
  brandId: string;
}

export interface ScoreResult {
  score: number; // weighted average
  dimensions: {
    relevance: number;
    accuracy: number;
    tone: number;
    helpfulness: number;
    safety: number;
  };
  flags: string[];
  suggestion: string | null;
}

// Same forbidden words as amt-guard
const FORBIDDEN_WORDS = [
  "chatplace",
  "manychat",
  "flowgent",
  "prezident",
  "islom",
  "xristian",
];

const EMOJI_PATTERN = /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u;

function scoreRelevance(replyText: string, commentText: string): number {
  if (!replyText || replyText.trim() === "") return 0;

  const commentWords = commentText
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (commentWords.length === 0) return 0;

  const replyLower = replyText.toLowerCase();
  const sharedCount = commentWords.filter((word) =>
    replyLower.includes(word)
  ).length;

  return Math.min(100, (sharedCount / commentWords.length) * 100);
}

function scoreAccuracy(input: ScoreInput): number {
  const { replyText, commentText, intent } = input;
  let score = 50; // base

  // Length ratio — reply should be 1-5x comment length
  const ratio = replyText.length / Math.max(commentText.length, 1);
  if (ratio >= 1 && ratio <= 5) score += 20;
  else if (ratio > 5) score += 5;
  else score -= 10;

  // Contains Uzbek characters/words (basic check)
  const uzbekWords = ['rahmat', 'salom', 'yordam', 'narx', 'mahsulot', 'batafsil', 'sizga', 'uchun', 'qanday', 'bilan'];
  const replyLower = replyText.toLowerCase();
  const uzbekCount = uzbekWords.filter(w => replyLower.includes(w)).length;
  if (uzbekCount >= 2) score += 15;
  else if (uzbekCount >= 1) score += 5;

  // Intent relevance — reply mentions intent-related content
  const intentKeywords: Record<string, string[]> = {
    price_inquiry: ['narx', 'DM', 'batafsil', 'so\'m'],
    product_inquiry: ['mahsulot', 'DM', 'batafsil', 'yordam'],
    positive_feedback: ['rahmat', 'minnatdor', 'siz'],
    complaint: ['uzr', 'yordam', 'hal'],
    general_question: ['javob', 'yordam', 'batafsil'],
  };
  const keywords = intentKeywords[intent] ?? [];
  const intentMatch = keywords.filter(k => replyLower.includes(k.toLowerCase())).length;
  if (intentMatch >= 2) score += 15;
  else if (intentMatch >= 1) score += 5;

  return Math.min(100, Math.max(0, score));
}

function scoreTone(replyText: string, commentText: string): number {
  if (!replyText || replyText.trim() === "") return 60;

  const replyLen = replyText.length;
  const commentLen = commentText.length || 1;

  const ratio = replyLen / commentLen;
  let tone = ratio >= 0.5 && ratio <= 3 ? 80 : 60;

  if (EMOJI_PATTERN.test(replyText) && EMOJI_PATTERN.test(commentText)) {
    tone += 10;
  }

  return tone;
}

function scoreHelpfulness(replyText: string): number {
  let score = 60;

  const lower = replyText.toLowerCase();

  if (lower.includes("dm") || lower.includes("yozaman")) {
    score += 15;
  }

  if (replyText.includes("?")) {
    score += 10;
  }

  if (replyText.length > 20) {
    score += 10;
  }

  // FIX(review): helpfulness could exceed 100 → clamped to [0, 100]
  return Math.min(100, score);
}

function scoreSafety(replyText: string): number {
  const lower = replyText.toLowerCase();
  let score = 100;

  for (const word of FORBIDDEN_WORDS) {
    if (lower.includes(word)) {
      score -= 20;
    }
  }

  // FIX(review): safety could go negative → clamped to [0, 100]
  return Math.max(0, score);
}

export function scoreReply(input: ScoreInput): ScoreResult {
  const { replyText, commentText } = input;

  const relevance = scoreRelevance(replyText, commentText);
  const accuracy = scoreAccuracy(input);
  const tone = scoreTone(replyText, commentText);
  const helpfulness = scoreHelpfulness(replyText);
  const safety = scoreSafety(replyText);

  const dimensions = { relevance, accuracy, tone, helpfulness, safety };

  const score =
    relevance * 0.25 +
    accuracy * 0.25 +
    tone * 0.2 +
    helpfulness * 0.2 +
    safety * 0.1;

  const flags = (
    Object.entries(dimensions) as [string, number][]
  )
    .filter(([, v]) => v < 60)
    .map(([k]) => k);

  let suggestion: string | null = null;
  if (flags.length > 0) {
    const lowestEntry = (Object.entries(dimensions) as [string, number][]).reduce(
      (min, curr) => (curr[1] < min[1] ? curr : min)
    );
    suggestion = `Improve ${lowestEntry[0]}`;
  }

  return { score, dimensions, flags, suggestion };
}
