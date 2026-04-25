import { describe, it, expect } from "vitest";
import { createSpan, endSpan, type SpanData } from "../src/tracer.js";

describe("tracer helpers", () => {
  it("creates a span data object", () => {
    const span = createSpan("guard.check", { brandId: "brand-123", pipeline: "comment_reply" });
    expect(span.name).toBe("guard.check");
    expect(span.attributes.brandId).toBe("brand-123");
    expect(span.attributes.pipeline).toBe("comment_reply");
    expect(span.startTime).toBeDefined();
    expect(span.endTime).toBeUndefined();
  });

  it("ends a span with latency", () => {
    const span = createSpan("intel.classify", { brandId: "brand-123" });
    const ended = endSpan(span, { model: "gpt-4o-mini", costUsd: 0.0003 });
    expect(ended.endTime).toBeDefined();
    expect(ended.latencyMs).toBeGreaterThanOrEqual(0);
    expect(ended.attributes.model).toBe("gpt-4o-mini");
    expect(ended.attributes.costUsd).toBe(0.0003);
  });
});
