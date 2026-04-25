import type { TranscriptMessage } from "./transcript.js";

export function shouldSummarize(messageCount: number, tokenEstimate: number): boolean {
  return tokenEstimate > 4000;
}

export function createSummary(messages: TranscriptMessage[]): string {
  // Stub: return last 3 messages concatenated as "summary"
  // Will be LLM-powered in production
  const recent = messages.slice(-3);
  return recent.map((m) => `${m.senderType}: ${m.content}`).join(" | ");
}
