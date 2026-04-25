/**
 * Generate text embeddings via OpenRouter/OpenAI compatible API.
 * Uses text-embedding-3-small (1536 dimensions).
 */

const EMBEDDING_MODEL = "openai/text-embedding-3-small";

export async function generateEmbedding(text: string): Promise<number[] | null> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: text,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      data: Array<{ embedding: number[] }>;
    };

    return data.data?.[0]?.embedding ?? null;
  } catch {
    return null;
  }
}

/**
 * Build search text from product fields for embedding.
 */
export function buildSearchText(product: {
  name: string;
  description?: string;
  category?: string;
  price?: number;
  currency?: string;
}): string {
  const parts = [product.name];
  if (product.description) parts.push(product.description);
  if (product.category) parts.push(product.category);
  if (product.price) parts.push(`${product.price} ${product.currency ?? "UZS"}`);
  return parts.join(" | ");
}
