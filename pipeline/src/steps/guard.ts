import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const breaker = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000, timeout: 3000 });

export interface GuardInput {
  replyText: string;
  originalComment: string;
  intent: string;
  brandId: BrandSlug;
}

export interface GuardOutput {
  approved: boolean;
  blockedReason?: string;
  flags: string[];
}

/**
 * CRITICAL: fail-safe principle.
 * If guard is unavailable (circuit breaker OPEN or any error),
 * the reply MUST be BLOCKED. We never allow unguarded content through.
 */
export async function stepGuard(
  input: GuardInput,
  baseUrl = "http://amt-guard:8083",
): Promise<GuardOutput> {
  const span = createSpan("guard.check", { brandId: input.brandId });
  try {
    const result = await breaker.call(async () => {
      // FIX(review): added 3000ms fetch timeout — guard must be fast
      const res = await fetch(`${baseUrl}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`guard responded ${res.status}`);
      return res.json() as Promise<GuardOutput>;
    });
    endSpan(span, { approved: result.approved });
    return result;
  } catch (error) {
    endSpan(span, { error: String(error) });
    // FAIL-SAFE: if guard is unavailable, BLOCK
    return { approved: false, blockedReason: "guard_unavailable", flags: [] };
  }
}
