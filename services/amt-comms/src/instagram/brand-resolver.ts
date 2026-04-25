import { Redis } from "ioredis";

const CACHE_TTL = 300; // 5 minutes
const CACHE_PREFIX = "ig-brand:";

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (!redis) {
    const url = process.env.REDIS_URL;
    if (!url) return null;
    try {
      redis = new Redis(url, { maxRetriesPerRequest: 3, lazyConnect: true });
    } catch {
      return null;
    }
  }
  return redis;
}

export interface ResolverOptions {
  apiUrl?: string;
  internalKey?: string;
}

/**
 * Resolve an Instagram Business Account ID to a brand slug.
 * Checks Redis cache first, falls back to phoenix-api.
 * Returns null if no brand is found.
 */
export async function resolveByInstagramAccount(
  accountId: string,
  opts: ResolverOptions = {}
): Promise<string | null> {
  const apiUrl = opts.apiUrl ?? process.env.API_URL ?? "http://phoenix-api:8080";
  const internalKey = opts.internalKey ?? process.env.SESSION_SECRET ?? "internal";

  // 1. Check Redis cache
  const r = getRedis();
  if (r) {
    try {
      const cached = await r.get(`${CACHE_PREFIX}${accountId}`);
      if (cached) return cached;
    } catch {
      // Cache miss or error — fall through to API
    }
  }

  // 2. Query phoenix-api
  try {
    const res = await fetch(
      `${apiUrl}/api/channels/resolve?instagram_account_id=${encodeURIComponent(accountId)}`,
      { headers: { "X-Internal-Key": internalKey } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { brandSlug: string };
    const slug = data.brandSlug;

    // 3. Cache the result
    if (r && slug) {
      try {
        await r.set(`${CACHE_PREFIX}${accountId}`, slug, "EX", CACHE_TTL);
      } catch {
        // Non-fatal cache write failure
      }
    }

    return slug;
  } catch {
    return null;
  }
}
