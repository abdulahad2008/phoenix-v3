import { Hono } from "hono";
import { generateToken, type AuthUser } from "../middleware/auth.js";
import { isDbAvailable, query } from "../db.js";

export const authRouter = new Hono();

// POST /api/auth/login — simple email/password login
// In production: check against users table with bcrypt
// For now: accept any email with password "phoenix" for dev
authRouter.post("/api/auth/login", async (c) => {
  let body: { email?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.email || !body.password) {
    return c.json({ error: "email and password required" }, 400);
  }

  // Check against users table with pgcrypto crypt()
  if (isDbAvailable()) {
    const result = await query(
      "SELECT id, email, role, name FROM users WHERE email = $1 AND password_hash = crypt($2, password_hash)",
      [body.email, body.password]
    );
    if (result.rows.length === 0) {
      return c.json({ error: "Invalid email or password" }, 401);
    }
    const row = result.rows[0];
    const user: AuthUser = { id: row.id, email: row.email, role: row.role };
    const token = generateToken(user);
    return c.json({ token, user: { ...user, name: row.name } });
  }

  // FIX(review): removed dev-mode auth backdoor — no login without DB in production
  return c.json({ error: "Database unavailable — login disabled" }, 503);
});

// GET /api/auth/me — get current user from token
authRouter.get("/api/auth/me", (c) => {
  const user = (c as any).get("user");
  if (!user) return c.json({ error: "Not authenticated" }, 401);
  return c.json(user);
});
