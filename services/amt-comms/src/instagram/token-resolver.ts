const cache = new Map<string, { token: string; expires: number }>();
const CACHE_TTL = 300_000; // 5 min

export async function resolveAccessToken(brandSlug?: string): Promise<string> {
  // Try per-brand token from channels table (via phoenix-api)
  if (brandSlug) {
    const cached = cache.get(brandSlug);
    if (cached && Date.now() < cached.expires) return cached.token;

    try {
      const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
      const key = process.env.SESSION_SECRET ?? "internal";
      const res = await fetch(
        `${apiUrl}/api/channels/resolve?brand_slug=${encodeURIComponent(brandSlug)}`,
        {
          headers: { "X-Internal-Key": key },
          signal: AbortSignal.timeout(3000),
        }
      );
      if (res.ok) {
        const data = await res.json() as { config?: { access_token?: string } };
        const token = data?.config?.access_token;
        if (token) {
          cache.set(brandSlug, { token, expires: Date.now() + CACHE_TTL });
          return token;
        }
      }
    } catch {
      // phoenix-api unreachable or channel has no per-brand token — fall through to global
    }
  }

  // Fallback to global token
  return process.env.META_ACCESS_TOKEN ?? "";
}
