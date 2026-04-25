import { Hono } from "hono";
import { evaluateGate } from "./ramp.js";
import { getApprovedCount, incrementApproved, setApprovedCount } from "./store.js";

export const trustRouter = new Hono();

trustRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-trust" })
);

trustRouter.get("/gate/:brandId", async (c) => {
  const brandId = c.req.param("brandId");
  const quality = Number(c.req.query("quality") ?? 0);
  const confidence = Number(c.req.query("confidence") ?? 0);

  // Try persistent source first (phoenix-api PostgreSQL)
  const apiUrl = process.env.API_URL;
  if (apiUrl) {
    try {
      const res = await fetch(`${apiUrl}/api/trust/${brandId}`, {
        headers: { 'X-Internal-Key': process.env.SESSION_SECRET ?? 'internal' },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = (await res.json()) as { approvedCount?: number };
        const approvedCount = data.approvedCount ?? 0;
        // Sync in-memory store
        setApprovedCount(brandId, approvedCount);
      }
    } catch {
      // Fall through to in-memory
    }
  }

  const approvedCount = getApprovedCount(brandId);
  const result = evaluateGate({ brandId, qualityScore: quality, confidence }, approvedCount);
  return c.json(result);
});

// FIX(review): approve endpoint had no auth → require X-Internal-Key header matching INTERNAL_API_KEY env var
trustRouter.post("/approve/:brandId", (c) => {
  const internalKey = process.env.INTERNAL_API_KEY;
  if (internalKey) {
    const provided = c.req.header("X-Internal-Key") ?? "";
    if (provided !== internalKey) {
      return c.json({ error: "Unauthorized" }, 401);
    }
  } else {
    console.warn("[amt-trust] INTERNAL_API_KEY not set — allowing all requests (dev mode)");
  }
  const brandId = c.req.param("brandId");
  const newCount = incrementApproved(brandId);
  return c.json({ brandId, approvedCount: newCount });
});
