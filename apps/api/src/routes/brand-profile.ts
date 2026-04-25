import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

export const brandProfileRouter = new Hono();

// GET /api/brands/:slug/profile — fetch full profile
brandProfileRouter.get("/api/brands/:slug/profile", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const result = await query(
    "SELECT id, slug, name, profile FROM brands WHERE slug = $1",
    [slug]
  );
  if (result.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const brand = result.rows[0];
  const profile = typeof brand.profile === "string"
    ? JSON.parse(brand.profile)
    : brand.profile ?? {};

  return c.json({ slug: brand.slug, name: brand.name, profile });
});

// PUT /api/brands/:slug/profile — replace entire profile
brandProfileRouter.put("/api/brands/:slug/profile", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT id FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const body = await c.req.json();
  const profile = body.profile ?? body;

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(profile), slug]
  );

  return c.json({ slug, profile, updated: true });
});

// PATCH /api/brands/:slug/profile/:section — update one section
brandProfileRouter.patch("/api/brands/:slug/profile/:section", async (c) => {
  const slug = c.req.param("slug");
  const section = c.req.param("section");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const VALID_SECTIONS = [
    "identity", "contact", "voice", "hours", "products", "collections",
    "promotions", "payment", "delivery", "return_policy", "faq",
    "objections", "differentiators", "guardrails", "escalation", "media_library",
  ];
  if (!VALID_SECTIONS.includes(section)) {
    return c.json({ error: `Invalid section: ${section}` }, 400);
  }

  const brand = await query(
    "SELECT id, profile FROM brands WHERE slug = $1",
    [slug]
  );
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const existing = typeof brand.rows[0].profile === "string"
    ? JSON.parse(brand.rows[0].profile)
    : brand.rows[0].profile ?? {};

  const body = await c.req.json();
  existing[section] = body;

  // Update meta timestamp
  if (!existing.meta) existing.meta = {};
  existing.meta.updated_at = new Date().toISOString();

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(existing), slug]
  );

  return c.json({ slug, section, data: body, updated: true });
});

// POST /api/brands/:slug/profile/publish — validate and publish profile
brandProfileRouter.post("/api/brands/:slug/profile/publish", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT id, profile FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const existing = typeof brand.rows[0].profile === "string"
    ? JSON.parse(brand.rows[0].profile)
    : brand.rows[0].profile ?? {};

  const errors: string[] = [];
  if (!existing.identity?.name) errors.push("identity.name is required");
  if (!existing.identity?.category) errors.push("identity.category is required");
  if (!existing.voice?.personality || existing.voice.personality.length < 2) errors.push("voice needs at least 2 personality traits");
  if (!existing.products || existing.products.length < 1) errors.push("at least 1 product required");
  if (!existing.payment?.methods || existing.payment.methods.length < 1) errors.push("at least 1 payment method required");
  if (!existing.delivery?.zones || existing.delivery.zones.length < 1) errors.push("at least 1 delivery zone required");

  if (errors.length > 0) {
    return c.json({ error: "Validation failed", errors }, 400);
  }

  const currentVersion = existing.meta?.version ?? 0;
  const newVersion = currentVersion + 1;

  try {
    await query(
      "INSERT INTO brand_profile_versions (brand_id, version, profile, published_by) VALUES ($1, $2, $3, $4)",
      [brand.rows[0].id, newVersion, JSON.stringify(existing), "operator"]
    );
  } catch {
    // Version table may not exist yet
  }

  existing.meta = {
    ...existing.meta,
    version: newVersion,
    publish_status: "published",
    published_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(existing), slug]
  );

  // Trigger RAG re-index for published products
  try {
    const products = existing.products ?? [];
    if (Array.isArray(products) && products.length > 0) {
      // Call the embed endpoint to regenerate product embeddings
      const brandId = brand.rows[0].id;

      // Fire-and-forget — don't block publish on embedding
      fetch(`http://amt-rag:8087/api/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand_id: brandId, products }),
      }).catch(() => {
        // Embedding is best-effort — log but don't fail publish
        console.error('[publish] RAG re-index failed for', slug);
      });

      // Also update the products table in PostgreSQL for KB search
      for (const product of products as Array<Record<string, unknown>>) {
        await query(
          `INSERT INTO products (brand_id, name, description, price, metadata)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (brand_id, name) DO UPDATE SET
             description = EXCLUDED.description,
             price = EXCLUDED.price,
             metadata = EXCLUDED.metadata,
             updated_at = NOW()`,
          [
            brandId,
            product.name ?? '',
            product.short_desc ?? product.long_desc ?? '',
            JSON.stringify(product.price ?? {}),
            JSON.stringify({ tags: product.tags, collection_id: product.collection_id, is_featured: product.is_featured }),
          ]
        ).catch(() => {
          // Products table might have different schema — skip silently
        });
      }
    }
  } catch (ragError) {
    console.error('[publish] RAG sync error:', ragError);
    // Don't fail publish — RAG is best-effort
  }

  return c.json({ slug, version: newVersion, publish_status: "published", published: true });
});
