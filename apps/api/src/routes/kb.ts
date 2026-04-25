import { Hono } from "hono";
import { isDbAvailable, query, resolveBrandId } from "../db.js";

interface MemoryProduct {
  id: string
  brandId: string
  name: string
  description: string
  price: number | null
  metadata: Record<string, unknown>
  createdAt: string
}

const productsByBrand: Record<string, MemoryProduct[]> = {};

export const kbRouter = new Hono();

// GET /api/kb/:brandId/products — list products for a brand
kbRouter.get("/api/kb/:brandId/products", (c) => {
  const brandId = c.req.param("brandId");
  const products = productsByBrand[brandId] ?? [];
  return c.json({ products, total: products.length });
});

// POST /api/kb/:brandId/products — add a product
kbRouter.post("/api/kb/:brandId/products", async (c) => {
  const brandId = c.req.param("brandId");
  const body = await c.req.json();
  const product = {
    id: crypto.randomUUID(),
    brandId,
    name: body.name ?? "",
    description: body.description ?? "",
    price: body.price ?? null,
    metadata: body.metadata ?? {},
    createdAt: new Date().toISOString(),
  };
  if (!productsByBrand[brandId]) productsByBrand[brandId] = [];
  productsByBrand[brandId].push(product);
  return c.json(product, 201);
});

// POST /api/kb/:brandId/import — bulk import stub
kbRouter.post("/api/kb/:brandId/import", async (c) => {
  const brandId = c.req.param("brandId");
  const body = await c.req.json();
  const items: Array<{ name?: string; description?: string; price?: number | null; metadata?: Record<string, unknown> }> = body.products ?? [];
  const imported = items.map((item) => ({
    id: crypto.randomUUID(),
    brandId,
    name: item.name ?? "",
    description: item.description ?? "",
    price: item.price ?? null,
    metadata: item.metadata ?? {},
    createdAt: new Date().toISOString(),
  }));
  if (!productsByBrand[brandId]) productsByBrand[brandId] = [];
  productsByBrand[brandId].push(...imported);
  return c.json({ imported: imported.length, products: imported });
});

// GET /api/kb/:brandId/search?q=...&topK=3 — DB-backed product search
kbRouter.get("/api/kb/:brandId/search", async (c) => {
  const brandId = c.req.param("brandId");
  const q = c.req.query("q") ?? "";
  const topK = parseInt(c.req.query("topK") ?? "3");

  if (isDbAvailable()) {
    try {
      const uuid = await resolveBrandId(brandId);
      if (!uuid) return c.json({ products: [] });

      const result = await query(
        `SELECT id, brand_id, name, description, price, currency, in_stock, stock_count, category, delivery_days, delivery_regions
         FROM products
         WHERE brand_id = $1
           AND (name ILIKE $2 OR description ILIKE $2 OR category ILIKE $2)
         LIMIT $3`,
        [uuid, `%${q}%`, topK]
      );
      return c.json({ products: result.rows });
    } catch (e) {
      console.error("[kb] DB search failed, returning empty:", e);
      return c.json({ products: [] });
    }
  }

  // Fallback: in-memory store
  const products = (productsByBrand[brandId] ?? [])
    .filter((p) => {
      const text = `${p.name} ${p.description}`.toLowerCase();
      return text.includes(q.toLowerCase());
    })
    .slice(0, topK);
  return c.json({ products });
});

// GET /api/kb/:brandId/semantic-search?q=...&topK=3
// Vector similarity search with ILIKE fallback
kbRouter.get("/api/kb/:brandId/semantic-search", async (c) => {
  const brandId = c.req.param("brandId");
  const q = c.req.query("q") ?? "";
  const topK = Math.min(Number(c.req.query("topK") ?? 3), 10);

  if (!q || !isDbAvailable()) {
    return c.json({ products: [], source: "none" });
  }

  const brandUuid = await resolveBrandId(brandId);
  if (!brandUuid) return c.json({ products: [], source: "none" });

  // Try vector search first
  try {
    // Generate query embedding
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (apiKey) {
      const embRes = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "openai/text-embedding-3-small",
          input: q,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (embRes.ok) {
        const embData = await embRes.json() as { data: Array<{ embedding: number[] }> };
        const queryEmbedding = embData.data?.[0]?.embedding;

        if (queryEmbedding) {
          // Vector similarity search
          const vectorResult = await query(
            `SELECT id, name, description, price, currency, in_stock, category,
                    1 - (embedding <=> $1::vector) as similarity
             FROM products
             WHERE brand_id = $2 AND embedding IS NOT NULL
             ORDER BY embedding <=> $1::vector
             LIMIT $3`,
            [`[${queryEmbedding.join(",")}]`, brandUuid, topK],
          );

          if (vectorResult.rows.length > 0) {
            return c.json({
              products: (vectorResult.rows as Array<{ similarity: string | number; [key: string]: unknown }>).map((r) => ({
                ...r,
                similarity: Number(Number(r.similarity).toFixed(3)),
              })),
              source: "vector",
            });
          }
        }
      }
    }
  } catch {
    // Vector search failed — fall through to ILIKE
  }

  // Fallback: ILIKE text search
  const textResult = await query(
    `SELECT id, name, description, price, currency, in_stock, category
     FROM products
     WHERE brand_id = $1 AND (name ILIKE $2 OR description ILIKE $2 OR category ILIKE $2)
     LIMIT $3`,
    [brandUuid, `%${q}%`, topK],
  );

  return c.json({
    products: textResult.rows,
    source: "text",
  });
});

// POST /api/kb/:brandId/embed — generate embeddings for all products
kbRouter.post("/api/kb/:brandId/embed", async (c) => {
  const brandId = c.req.param("brandId");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brandUuid = await resolveBrandId(brandId);
  if (!brandUuid) return c.json({ error: "Brand not found" }, 404);

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return c.json({ error: "OPENROUTER_API_KEY required" }, 503);

  // Fetch all products without embeddings
  const products = await query(
    "SELECT id, name, description, price, currency, category FROM products WHERE brand_id = $1 AND embedding IS NULL",
    [brandUuid],
  );

  let embedded = 0;
  for (const product of products.rows as Array<{ id: string; name: string; description: string; price: number | null; currency: string; category: string }>) {
    const searchText = [product.name, product.description, product.category, `${product.price} ${product.currency}`].filter(Boolean).join(" | ");

    try {
      const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: "openai/text-embedding-3-small", input: searchText }),
        signal: AbortSignal.timeout(10_000),
      });

      if (res.ok) {
        const data = await res.json() as { data: Array<{ embedding: number[] }> };
        const embedding = data.data?.[0]?.embedding;
        if (embedding) {
          await query(
            "UPDATE products SET embedding = $1::vector, search_text = $2 WHERE id = $3",
            [`[${embedding.join(",")}]`, searchText, product.id],
          );
          embedded++;
        }
      }
    } catch {
      // Skip failed products
    }
  }

  return c.json({ embedded, total: products.rows.length });
});

// GET /api/kb/:brandId/missed — conversations where AI had low confidence or no product match
kbRouter.get("/api/kb/:brandId/missed", async (c) => {
  const brandId = c.req.param("brandId");

  if (isDbAvailable()) {
    try {
      // Query conversations where AI had low confidence or no product match
      const result = await query(
        `SELECT id, external_user_id, channel, status, created_at
         FROM conversations
         WHERE brand_id = $1 AND status = 'awaiting_human'
         ORDER BY created_at DESC
         LIMIT 50`,
        [brandId]
      );
      return c.json({ missed: result.rows, total: result.rows.length });
    } catch {
      return c.json({ missed: [], total: 0 });
    }
  }

  return c.json({ missed: [], total: 0 });
});
