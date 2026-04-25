import jwt from "jsonwebtoken";

const JWT_SECRET = "dev-secret-change-me";

export function getTestToken(role: "admin" | "manager" | "viewer" = "admin"): string {
  return jwt.sign({ id: "test-user", email: `${role}@test.com`, role }, JWT_SECRET, { expiresIn: "1h" });
}

export function authHeader(role?: "admin" | "manager" | "viewer"): Record<string, string> {
  return { Authorization: `Bearer ${getTestToken(role)}` };
}
