import { createSpan, endSpan } from "@phoenix/observability";

export interface TriggerInput {
  brandId: string;
  conversationId: string;
  userId: string;
  intent: string;
  sentiment: { score: number; label: string };
  purchaseIntent: { score: number; signals: string[] };
}

interface ProactiveAction {
  actionType: string;
  proposedMessage: string;
  reason: string;
  confidence: number;
  expectedOutcome: string;
  expiresInHours: number;
}

/**
 * Evaluate if a proactive action should be queued based on intelligence signals.
 * Returns null if no action warranted, or an action to queue.
 */
export function evaluateProactiveAction(input: TriggerInput): ProactiveAction | null {
  const { intent, sentiment, purchaseIntent } = input;

  // Rule 1: High purchase intent + positive sentiment → upsell
  if (purchaseIntent.score >= 0.7 && sentiment.score > 0) {
    return {
      actionType: "upsell",
      proposedMessage: `Salom! Sizga yana qo'shimcha mahsulotlarimiz ham yoqishi mumkin. Ko'rib chiqasizmi? 🎁`,
      reason: `Yuqori xarid niyati (${(purchaseIntent.score * 100).toFixed(0)}%) va ijobiy kayfiyat`,
      confidence: Math.min(1, purchaseIntent.score * 0.9),
      expectedOutcome: "Qo'shimcha sotish imkoniyati",
      expiresInHours: 24,
    };
  }

  // Rule 2: High purchase intent + neutral/any sentiment → followup
  if (purchaseIntent.score >= 0.5 && intent !== "spam" && intent !== "toxic") {
    return {
      actionType: "followup",
      proposedMessage: `Salom! Mahsulotlarimiz haqida savolingiz bormi? Yordam berishga tayyorman 😊`,
      reason: `O'rtacha-yuqori xarid niyati (${(purchaseIntent.score * 100).toFixed(0)}%), savol javobsiz qolgan bo'lishi mumkin`,
      confidence: purchaseIntent.score * 0.8,
      expectedOutcome: "Mijoz qaytib murojaat qiladi",
      expiresInHours: 48,
    };
  }

  // Rule 3: Negative sentiment + was a customer → reengagement
  if (sentiment.score < -0.3 && intent === "complaint") {
    return {
      actionType: "reengagement",
      proposedMessage: `Salom! Oldingi murojaat bo'yicha uzr so'raymiz. Muammoni hal qildikmi? Qanday yordam bera olaman?`,
      reason: `Salbiy kayfiyat (${sentiment.score.toFixed(2)}) — shikoyat, qayta bog'lanish kerak`,
      confidence: Math.min(1, Math.abs(sentiment.score) * 0.7),
      expectedOutcome: "Mijoz muammosini hal qilish, sodiqlikni tiklash",
      expiresInHours: 72,
    };
  }

  return null; // No action warranted
}

/**
 * Fire-and-forget: evaluate and queue proactive action if warranted.
 */
export function triggerProactiveAction(
  input: TriggerInput,
  apiUrl = "http://phoenix-api:8080",
): void {
  const action = evaluateProactiveAction(input);
  if (!action) return;

  const span = createSpan("proactive.trigger", {
    brandId: input.brandId,
    actionType: action.actionType,
  });

  const expiresAt = new Date(Date.now() + action.expiresInHours * 60 * 60 * 1000).toISOString();

  fetch(`${apiUrl}/api/queued-actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brandId: input.brandId,
      conversationId: input.conversationId,
      actionType: action.actionType,
      proposedMessage: action.proposedMessage,
      reason: action.reason,
      confidence: action.confidence,
      expectedOutcome: action.expectedOutcome,
      expiresAt,
    }),
    signal: AbortSignal.timeout(3000),
  })
    .then(() => endSpan(span, { queued: true, actionType: action.actionType }))
    .catch(() => endSpan(span, { queued: false, error: "fetch failed" }));
}
