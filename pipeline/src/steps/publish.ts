import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const breaker = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000, timeout: 3000 });

export interface PublishInput {
  commentId: string;
  brandId: BrandSlug;
  replyText: string;
}

export interface PublishOutput {
  published: boolean;
  replyId?: string;
}

/**
 * Publish step — no graceful fallback. If publish fails, the error
 * propagates and the job goes to the DLQ.
 */
export async function stepPublish(
  input: PublishInput,
  baseUrl = "http://amt-comms:8088",
): Promise<PublishOutput> {
  const span = createSpan("comms.publish", { brandId: input.brandId, commentId: input.commentId });
  try {
    const result = await breaker.call(async () => {
      // FIX(review): added 5000ms fetch timeout to prevent hung connections
      const res = await fetch(`${baseUrl}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`comms responded ${res.status}`);
      return res.json() as Promise<PublishOutput>;
    });
    endSpan(span, { published: result.published });
    return result;
  } catch (error) {
    endSpan(span, { error: String(error) });
    // No fallback — let it throw so the job goes to DLQ
    throw error;
  }
}
