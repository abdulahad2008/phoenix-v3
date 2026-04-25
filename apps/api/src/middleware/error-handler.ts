import type { Context, Next } from "hono";
export async function errorHandler(c: Context, next: Next) {
  try { await next(); }
  catch (error) {
    const status = error instanceof HTTPError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Internal Server Error";
    return c.json({ error: message }, status as any);
  }
}
export class HTTPError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
