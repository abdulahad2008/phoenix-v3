import { type Context, type Next } from "hono";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";

export interface AuthUser {
  id: string;
  email: string;
  role: "viewer" | "manager" | "admin";
}

// Middleware: verify JWT token from Authorization: Bearer <token>
export async function authMiddleware(c: Context, next: Next) {
  // Skip auth for health, webhooks, and auth endpoints
  const path = c.req.path;
  // Skip auth for health, webhooks, auth endpoints
  // Internal services use X-Internal-Key header
  const internalKey = c.req.header("X-Internal-Key");
  if (path === "/health" || path.startsWith("/webhook/") || path.startsWith("/api/webhooks/") || path === "/api/auth/login" || path === "/api/events" || internalKey === (process.env.SESSION_SECRET ?? "internal")) {
    return next();
  }

  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Authorization header required" }, 401);
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthUser;
    c.set("user", payload);
    return next();
  } catch {
    return c.json({ error: "Invalid or expired token" }, 401);
  }
}

// RBAC: require minimum role
export function requireRole(...roles: Array<"viewer" | "manager" | "admin">) {
  return async (c: Context, next: Next) => {
    const user = c.get("user") as AuthUser | undefined;
    if (!user) return c.json({ error: "Not authenticated" }, 401);

    const roleHierarchy = { viewer: 1, manager: 2, admin: 3 };
    const userLevel = roleHierarchy[user.role] ?? 0;
    const minLevel = Math.min(...roles.map(r => roleHierarchy[r]));

    if (userLevel < minLevel) {
      return c.json({ error: "Insufficient permissions" }, 403);
    }
    return next();
  };
}

// Helper: generate JWT token
export function generateToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: "24h" });
}
