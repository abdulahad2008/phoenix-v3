const IG_GRAPH_BASE = "https://graph.instagram.com/v25.0";

const cache = new Map<string, string>();

/**
 * Resolve Instagram user ID to username via Graph API.
 * Cached in memory. Returns userId as fallback if API fails.
 */
export async function resolveUsername(userId: string): Promise<string> {
  const cached = cache.get(userId);
  if (cached) return cached;

  const accessToken = process.env.META_ACCESS_TOKEN;
  if (!accessToken) return userId;

  try {
    const res = await fetch(
      `${IG_GRAPH_BASE}/${userId}?fields=username&access_token=${accessToken}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return userId;
    const data = (await res.json()) as { username?: string };
    const username = data.username ?? userId;
    cache.set(userId, username);
    return username;
  } catch {
    return userId;
  }
}
