import { describe, it, expect } from "vitest";
import {
  searchProducts,
  getPrice,
  checkStock,
  checkDelivery,
} from "../src/retriever.js";

// ---------- searchProducts ----------

describe("searchProducts", () => {
  it("finds matching products by keyword", () => {
    const results = searchProducts("ko'ylagi", "wolteruz");
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((p) => p.name.toLowerCase().includes("ko'ylagi"))).toBe(true);
  });

  it("returns empty array for no match", () => {
    const results = searchProducts("xyznonexistentterm", "wolteruz");
    expect(results).toHaveLength(0);
  });

  it("filters by brandId — brand isolation", () => {
    const results = searchProducts("ko'ylagi", "nonexistent-brand");
    expect(results).toHaveLength(0);
  });

  it("does not return products from another brand", () => {
    const results = searchProducts("futbolka", "nonexistent-brand");
    expect(results.every((p) => p.brandId === "nonexistent-brand")).toBe(true);
  });

  it("respects topK limit", () => {
    const results = searchProducts("tashkent", "wolteruz", 2);
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it("returns all brand products when multiple match", () => {
    const results = searchProducts("kiyim", "wolteruz");
    expect(results.length).toBeGreaterThan(1);
  });

  it("defaults topK to 5", () => {
    const results = searchProducts("a", "wolteruz");
    expect(results.length).toBeLessThanOrEqual(5);
  });
});

// ---------- getPrice ----------

describe("getPrice", () => {
  it("returns correct price for valid product", () => {
    const result = getPrice("wz-1", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.price).toBe(299000);
    expect(result!.currency).toBe("UZS");
  });

  it("returns correct price for another product", () => {
    const result = getPrice("wz-4", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.price).toBe(149000);
    expect(result!.currency).toBe("UZS");
  });

  it("returns null for unknown product", () => {
    const result = getPrice("unknown-id", "wolteruz");
    expect(result).toBeNull();
  });

  it("returns null when brandId does not match", () => {
    const result = getPrice("wz-1", "other-brand");
    expect(result).toBeNull();
  });
});

// ---------- checkStock ----------

describe("checkStock", () => {
  it("returns correct stock info for in-stock product", () => {
    const result = checkStock("wz-1", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.inStock).toBe(true);
    expect(result!.count).toBe(45);
  });

  it("returns inStock false for out-of-stock product", () => {
    const result = checkStock("wz-8", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.inStock).toBe(false);
    expect(result!.count).toBe(0);
  });

  it("returns null for unknown product", () => {
    const result = checkStock("nope", "wolteruz");
    expect(result).toBeNull();
  });

  it("returns null when brandId does not match", () => {
    const result = checkStock("wz-1", "other-brand");
    expect(result).toBeNull();
  });
});

// ---------- checkDelivery ----------

describe("checkDelivery", () => {
  it("returns available=true for valid region", () => {
    const result = checkDelivery("wz-1", "tashkent", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.available).toBe(true);
    expect(result!.days).toBe(2);
  });

  it("returns available=false for region not in deliveryRegions", () => {
    const result = checkDelivery("wz-5", "fergana", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.available).toBe(false);
    expect(result!.days).toBe(-1);
  });

  it("is case-insensitive for region", () => {
    const result = checkDelivery("wz-1", "Tashkent", "wolteruz");
    expect(result).not.toBeNull();
    expect(result!.available).toBe(true);
  });

  it("returns null for unknown product", () => {
    const result = checkDelivery("nope", "tashkent", "wolteruz");
    expect(result).toBeNull();
  });

  it("returns null when brandId does not match", () => {
    const result = checkDelivery("wz-1", "tashkent", "other-brand");
    expect(result).toBeNull();
  });
});

// ---------- HTTP endpoints ----------

describe("POST /api/search", () => {
  it("returns matching products for a valid query", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "ko'ylagi", brand_id: "wolteruz" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json() as { products: unknown[] };
    expect(Array.isArray(data.products)).toBe(true);
    expect(data.products.length).toBeGreaterThan(0);
  });

  it("returns empty array when no results", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "xyznonexistentterm", brand_id: "wolteruz" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json() as { products: unknown[] };
    expect(data.products).toHaveLength(0);
  });

  it("returns 400 when query or brand_id is missing", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "ko'ylagi" }), // missing brand_id
    });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/products/:brandId", () => {
  it("returns only products for the given brand", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/api/products/wolteruz");
    expect(res.status).toBe(200);
    const data = await res.json() as { products: Array<{ brandId: string }> };
    expect(Array.isArray(data.products)).toBe(true);
    expect(data.products.length).toBeGreaterThan(0);
    expect(data.products.every((p) => p.brandId === "wolteruz")).toBe(true);
  });

  it("returns empty for nonexistent brand", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/api/products/nonexistent");
    expect(res.status).toBe(200);
    const data = await res.json() as { products: unknown[] };
    expect(data.products).toHaveLength(0);
  });
});

describe("GET /health", () => {
  it("returns 200 with status ok", async () => {
    const { createApp } = await import("../src/index.js");
    const app = createApp();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const data = await res.json() as { status: string };
    expect(data.status).toBe("ok");
  });
});
