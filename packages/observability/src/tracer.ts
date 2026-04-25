import { trace, type Span, SpanStatusCode } from "@opentelemetry/api";

// Simple, testable span data helpers
export interface SpanData {
  name: string;
  attributes: Record<string, string | number | boolean>;
  startTime: number;
  endTime?: number;
  latencyMs?: number;
}

export function createSpan(name: string, attributes: Record<string, string | number | boolean> = {}): SpanData {
  return { name, attributes: { ...attributes }, startTime: Date.now() };
}

export function endSpan(span: SpanData, extraAttributes: Record<string, string | number | boolean> = {}): SpanData {
  const endTime = Date.now();
  return { ...span, attributes: { ...span.attributes, ...extraAttributes }, endTime, latencyMs: endTime - span.startTime };
}

// OTLP-backed helpers (used in production, harder to unit test)
const TRACER_NAME = "phoenix";
export function getTracer() { return trace.getTracer(TRACER_NAME); }

export async function withSpan<T>(
  name: string,
  attributes: Record<string, string | number | boolean>,
  fn: (span: Span) => Promise<T>
): Promise<T> {
  const tracer = getTracer();
  return tracer.startActiveSpan(name, async (span) => {
    for (const [key, value] of Object.entries(attributes)) { span.setAttribute(key, value); }
    try {
      const result = await fn(span);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally { span.end(); }
  });
}
