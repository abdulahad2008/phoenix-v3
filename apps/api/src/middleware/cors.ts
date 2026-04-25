import type { Context, Next } from "hono";

const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

const isProduction = process.env.NODE_ENV === "production";

export async function corsMiddleware(c: Context, next: Next) {
  const origin = c.req.header("Origin");

  if (origin) {
    // If ALLOWED_ORIGINS is configured, check against the list
    // If empty and not production, allow all origins (dev convenience)
    const allowed =
      ALLOWED_ORIGINS.length > 0
        ? ALLOWED_ORIGINS.includes(origin)
        : !isProduction;

    if (allowed) {
      c.header("Access-Control-Allow-Origin", origin);
      c.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      c.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
      c.header("Access-Control-Allow-Credentials", "true");
      c.header("Access-Control-Max-Age", "86400");
    }
  }

  // Handle preflight
  if (c.req.method === "OPTIONS") {
    return c.text("", 204 as any);
  }

  return next();
}
