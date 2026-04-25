import type { Context, Next } from "hono";
import { createSpan, endSpan } from "@phoenix/observability";
export async function tracingMiddleware(c: Context, next: Next) {
  const span = createSpan("http.request", { method: c.req.method, path: c.req.path });
  await next();
  const ended = endSpan(span, { status: c.res.status });
  c.header("X-Response-Time", `${ended.latencyMs}ms`);
}
