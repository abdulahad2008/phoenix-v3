import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const breaker = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000, timeout: 3000 });

export interface ClassifyInput {
  text: string;
  brandId: BrandSlug;
}

export interface ClassifyOutput {
  intent: string;
  confidence: number;
  isCommercial: boolean;
  needsDm: boolean;
  reasoning: string;
  sentiment: { score: number; label: string; confidence: number };
  purchaseIntent: { score: number; signals: string[] };
}

export async function stepClassify(
  input: ClassifyInput,
  baseUrl = "http://amt-intel:8082",
): Promise<ClassifyOutput> {
  const span = createSpan("intel.classify", { brandId: input.brandId });
  try {
    const result = await breaker.call(async () => {
      // FIX(review): added 5000ms fetch timeout to prevent hung connections
      const res = await fetch(`${baseUrl}/classify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`intel responded ${res.status}`);
      return res.json() as Promise<ClassifyOutput>;
    });
    endSpan(span, { intent: result.intent, confidence: result.confidence });
    return result;
  } catch (error) {
    endSpan(span, { error: String(error) });
    return {
      intent: "ambiguous",
      confidence: 0,
      isCommercial: false,
      needsDm: false,
      reasoning: "classifier unavailable",
      sentiment: { score: 0, label: "neutral", confidence: 0 },
      purchaseIntent: { score: 0, signals: [] },
    };
  }
}
