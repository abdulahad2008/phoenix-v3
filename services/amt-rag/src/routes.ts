import { Hono } from "hono";
import {
  searchProducts,
  getPrice,
  checkStock,
  checkDelivery,
} from "./retriever.js";
import { getProducts } from "./mock-data.js";

export const ragRouter = new Hono();

ragRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-rag" })
);

// POST /api/search — {query, brand_id, top_k?} → {products: Product[]}
// Tries phoenix-api DB first, falls back to in-memory mock data
ragRouter.post("/api/search", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { query?: string; brand_id?: string; top_k?: number };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  if (!body.query || !body.brand_id) {
    return c.json({ error: "query and brand_id are required" }, 400);
  }

  // Try phoenix-api DB-backed search first
  const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
  try {
    const res = await fetch(
      `${apiUrl}/api/kb/${encodeURIComponent(body.brand_id)}/search?q=${encodeURIComponent(body.query)}&topK=${body.top_k ?? 5}`,
      {
        headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
        signal: AbortSignal.timeout(3000),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { products?: unknown[] };
      if (data.products && data.products.length > 0) {
        return c.json(data);
      }
    }
  } catch {
    // DB unavailable — fall through to mock data
  }

  // Fallback to in-memory mock data
  const products = searchProducts(body.query, body.brand_id, body.top_k);
  return c.json({ products });
});

// GET /api/price?product_id=&brand_id= → {price, currency}
ragRouter.get("/api/price", (c) => {
  const productId = c.req.query("product_id");
  const brandId = c.req.query("brand_id");
  if (!productId || !brandId) {
    return c.json({ error: "product_id and brand_id are required" }, 400);
  }
  const result = getPrice(productId, brandId);
  if (!result) return c.json({ error: "Product not found" }, 404);
  return c.json(result);
});

// GET /api/stock?product_id=&brand_id= → {inStock, count}
ragRouter.get("/api/stock", (c) => {
  const productId = c.req.query("product_id");
  const brandId = c.req.query("brand_id");
  if (!productId || !brandId) {
    return c.json({ error: "product_id and brand_id are required" }, 400);
  }
  const result = checkStock(productId, brandId);
  if (!result) return c.json({ error: "Product not found" }, 404);
  return c.json(result);
});

// GET /api/delivery?product_id=&region=&brand_id= → {available, days}
ragRouter.get("/api/delivery", (c) => {
  const productId = c.req.query("product_id");
  const region = c.req.query("region");
  const brandId = c.req.query("brand_id");
  if (!productId || !region || !brandId) {
    return c.json(
      { error: "product_id, region and brand_id are required" },
      400
    );
  }
  const result = checkDelivery(productId, region, brandId);
  if (!result) return c.json({ error: "Product not found" }, 404);
  return c.json(result);
});

// GET /search?q=...&brandId=...&topK=3 — lightweight search for pipeline compose step
// Tries phoenix-api DB first, falls back to in-memory mock data
ragRouter.get("/search", async (c) => {
  const q = c.req.query("q") ?? "";
  const brandId = c.req.query("brandId") ?? "";
  const topK = parseInt(c.req.query("topK") ?? "3");
  if (!q || !brandId) {
    return c.json({ error: "q and brandId are required" }, 400);
  }

  // Try phoenix-api DB-backed search first
  const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
  try {
    const res = await fetch(
      `${apiUrl}/api/kb/${encodeURIComponent(brandId)}/search?q=${encodeURIComponent(q)}&topK=${topK}`,
      {
        headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
        signal: AbortSignal.timeout(3000),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { products?: unknown[] };
      if (data.products && data.products.length > 0) {
        return c.json(data);
      }
    }
  } catch {
    // DB unavailable — fall through to mock data
  }

  // Fallback to in-memory mock data
  const products = searchProducts(q, brandId, topK);
  return c.json({ products });
});

// GET /api/products/:brandId — all products for brand
ragRouter.get("/api/products/:brandId", (c) => {
  const brandId = c.req.param("brandId");
  const products = getProducts().filter((p) => p.brandId === brandId);
  return c.json({ products });
});
