export interface TrustGateInput {
  brandId: string;
  qualityScore: number;
  confidence: number;
}

export interface TrustGateResult {
  decision: "auto_publish" | "awaiting_human";
  level: number;
  approvedCount: number;
}

function getLevel(approvedCount: number): number {
  if (approvedCount < 10) return 1;
  if (approvedCount < 25) return 2;
  if (approvedCount < 50) return 3;
  return 4;
}

export function evaluateGate(input: TrustGateInput, approvedCount: number): TrustGateResult {
  const level = getLevel(approvedCount);

  let decision: "auto_publish" | "awaiting_human";

  switch (level) {
    case 1:
      decision = "awaiting_human";
      break;
    case 2:
      decision =
        input.confidence > 0.7 && input.qualityScore >= 50
          ? "auto_publish"
          : "awaiting_human";
      break;
    // FIX(review): level 3/4 auto-published with no quality gate → require minimum quality thresholds
    case 3:
      decision = input.qualityScore >= 50 ? "auto_publish" : "awaiting_human";
      break;
    case 4:
    default:
      decision = input.qualityScore >= 30 ? "auto_publish" : "awaiting_human";
      break;
  }

  return { decision, level, approvedCount };
}
