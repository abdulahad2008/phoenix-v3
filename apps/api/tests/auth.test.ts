import { describe, it, expect, beforeAll } from "vitest";
import { createApp } from "../src/index.js";

describe("Authentication", () => {
  const app = createApp();

  describe("POST /api/auth/login", () => {
    it("returns JWT token for valid login", async () => {
      const res = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@test.com", password: "phoenix" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBeDefined();
      expect(body.user.email).toBe("admin@test.com");
      expect(body.user.role).toBe("admin");
    });

    it("returns 400 for missing fields", async () => {
      const res = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "test@test.com" }),
      });
      expect(res.status).toBe(400);
    });

    it("assigns manager role for manager email", async () => {
      const res = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "manager@test.com", password: "phoenix" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user.role).toBe("manager");
    });

    it("assigns viewer role for regular email", async () => {
      const res = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@test.com", password: "phoenix" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user.role).toBe("viewer");
    });
  });

  describe("Protected endpoints", () => {
    let token: string;

    beforeAll(async () => {
      const res = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@test.com", password: "phoenix" }),
      });
      const body = await res.json();
      token = body.token;
    });

    it("GET /api/brands returns 401 without token", async () => {
      const res = await app.request("/api/brands");
      expect(res.status).toBe(401);
    });

    it("GET /api/brands returns 200 with valid token", async () => {
      const res = await app.request("/api/brands", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
    });

    it("GET /api/auth/me returns user info", async () => {
      const res = await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.email).toBe("admin@test.com");
    });

    it("GET /health is accessible without token", async () => {
      const res = await app.request("/health");
      expect(res.status).toBe(200);
    });

    it("returns 401 for invalid token", async () => {
      const res = await app.request("/api/brands", {
        headers: { Authorization: "Bearer invalid-token" },
      });
      expect(res.status).toBe(401);
    });
  });
});
