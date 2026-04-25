import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";

const breaker = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000, timeout: 3000 });

const API_URL = process.env.API_URL ?? "http://phoenix-api:8080";

export interface TrustGateInput {
  brandId: BrandSlug;
  qualityScore: number;
  confidence: number;
}

export interface TrustGateOutput {
  decision: "auto_reply" | "awaiting_human";
  reason: string;
}

/** Mirrors services/amt-trust/src/ramp.ts getLevel */
function getLevel(approvedCount: number): number {
  if (approvedCount < 10) return 1;
  if (approvedCount < 25) return 2;
  if (approvedCount < 50) return 3;
  return 4;
}

/** Local gate decision — same logic as amt-trust ramp.ts evaluateGate */
function evaluateGateLocally(
  input: TrustGateInput,
  approvedCount: number,
): TrustGateOutput {
  const level = getLevel(approvedCount);

  switch (level) {
    case 1:
      return { decision: "awaiting_human", reason: `trust_level_1 (approved=${approvedCount})` };
    case 2:
      return input.confidence > 0.7 && input.qualityScore >= 50
        ? { decision: "auto_reply", reason: `trust_level_2_auto (approved=${approvedCount})` }
        : { decision: "awaiting_human", reason: `trust_level_2_low_confidence (approved=${approvedCount})` };
    case 3:
      return input.qualityScore >= 50
        ? { decision: "auto_reply", reason: `trust_level_3_auto (approved=${approvedCount})` }
        : { decision: "awaiting_human", reason: `trust_level_3_low_quality (approved=${approvedCount})` };
    case 4:
    default:
      return input.qualityScore >= 30
        ? { decision: "auto_reply", reason: `trust_level_4_auto (approved=${approvedCount})` }
        : { decision: "awaiting_human", reason: `trust_level_4_low_quality (approved=${approvedCount})` };
  }
}

interface PhoenixApiTrustResponse {
  brandId: string;
  level: number;
  approvedCount: number;
}

/** Primary path: read trust data from phoenix-api (PostgreSQL-backed, persistent) */
async function fetchTrustFromDb(brandId: BrandSlug): Promise<PhoenixApiTrustResponse> {
  const url = `${API_URL}/api/trust/${brandId}`;
  const headers: Record<string, string> = {};
  if (process.env.SESSION_SECRET) {
    headers["Authorization"] = `Bearer ${process.env.SESSION_SECRET}`;
  }
  const res = await fetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(5000),
    headers,
  });
  if (!res.ok) throw new Error(`phoenix-api trust responded ${res.status}`);
  return res.json() as Promise<PhoenixApiTrustResponse>;
}

/** Fallback path: call amt-trust in-memory service */
async function fetchTrustFromService(
  input: TrustGateInput,
  baseUrl: string,
): Promise<TrustGateOutput> {
  return breaker.call(async () => {
    const url = `${baseUrl}/gate/${input.brandId}?quality=${input.qualityScore}&confidence=${input.confidence}`;
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`amt-trust responded ${res.status}`);
    return res.json() as Promise<TrustGateOutput>;
  });
}

export async function stepTrustGate(
  input: TrustGateInput,
  baseUrl = "http://amt-trust:8085",
): Promise<TrustGateOutput> {
  const span = createSpan("trust.gate", { brandId: input.brandId });
  try {
    // 1. Primary: read from PostgreSQL via phoenix-api (persistent across restarts)
    const dbTrust = await fetchTrustFromDb(input.brandId);
    const result = evaluateGateLocally(input, dbTrust.approvedCount);
    endSpan(span, { decision: result.decision, source: "postgresql" });
    return result;
  } catch (dbError) {
    // 2. Fallback: call amt-trust in-memory service
    try {
      const result = await fetchTrustFromService(input, baseUrl);
      endSpan(span, { decision: result.decision, source: "amt-trust-fallback" });
      return result;
    } catch (serviceError) {
      endSpan(span, { error: String(serviceError), dbError: String(dbError) });
      // 3. Last resort: require human review
      return { decision: "awaiting_human", reason: "trust_gate_unavailable" };
    }
  }
}
