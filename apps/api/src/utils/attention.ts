/**
 * Calculate the sentimentDeclining component of attention score.
 * Returns 0-15 points based on sentiment trajectory.
 *
 * Rules:
 * - If last 3+ messages trend strictly downward AND average < -0.2: +15 points
 * - If recent average sentiment < -0.3: +10 points
 * - If recent average sentiment < -0.1: +5 points
 * - Otherwise: 0
 */
export function calcSentimentDeclining(trajectory: number[]): number {
  if (!trajectory || trajectory.length < 2) return 0;

  const recent = trajectory.slice(-5); // last 5 messages
  const avgRecent = recent.reduce((a, b) => a + b, 0) / recent.length;

  // Check for declining trend (each score <= previous)
  if (recent.length >= 3) {
    const declining = recent.slice(1).every((s, i) => s <= recent[i]);
    if (declining && avgRecent < -0.2) return 15;
  }

  if (avgRecent < -0.3) return 10;
  if (avgRecent < -0.1) return 5;

  return 0;
}
