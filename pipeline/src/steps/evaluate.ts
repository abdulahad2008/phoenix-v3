import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const breaker = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000, timeout: 3000 });

export interface EvaluateInput {
  replyText: string;
  commentText: string;
  intent: string;
  brandId: BrandSlug;
}

export interface EvaluateOutput {
  score: number;
  details: Record<string, number>;
}

export async function stepEvaluate(
  input: EvaluateInput,
  baseUrl = "http://amt-eval:8084",
): Promise<EvaluateOutput> {
  const span = createSpan("eval.score", { brandId: input.brandId });
  try {
    const result = await breaker.call(async () => {
      // FIX(review): added 5000ms fetch timeout to prevent hung connections
      const res = await fetch(`${baseUrl}/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`eval responded ${res.status}`);
      return res.json() as Promise<EvaluateOutput>;
    });
    endSpan(span, { score: result.score });
    return result;
  } catch (error) {
    endSpan(span, { error: String(error) });
    // Fallback: conservative score
    return { score: 50, details: {} };
  }
}
