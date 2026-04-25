import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { logger } from '@/lib/logger'

const PHOENIX_API_URL = process.env.PHOENIX_API_URL
const PHOENIX_API_KEY = process.env.PHOENIX_API_KEY

// FIX(review): validate path stays within /api/ to prevent SSRF
const ALLOWED_PATH_PREFIX = '/api/'
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BRAND_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,48}[a-z0-9]$/i

export interface PhoenixProxyOptions {
  minRole?: 'viewer' | 'operator' | 'admin'
}

/**
 * Validate a conversation ID is a proper UUID.
 * Returns null if valid, or a 400 NextResponse if invalid.
 */
export function validateConversationId(id: string): NextResponse | null {
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid conversation ID' }, { status: 400 })
  }
  return null
}

/**
 * Validate a brand identifier is a UUID or a safe slug.
 * Returns null if valid, or a 400 NextResponse if invalid.
 */
export function validateBrandParam(param: string): NextResponse | null {
  if (UUID_REGEX.test(param)) return null
  if (BRAND_SLUG_REGEX.test(param)) return null
  return NextResponse.json({ error: 'Invalid brand identifier' }, { status: 400 })
}

/**
 * Proxy a request to phoenix-api with MC auth.
 * MC auth is verified first, then forwarded with X-Internal-Key.
 */
export async function phoenixProxy(
  request: NextRequest,
  phoenixPath: string,
  options: PhoenixProxyOptions = {}
): Promise<NextResponse> {
  // FIX(review): fail-closed if PHOENIX_API_URL or PHOENIX_API_KEY not configured
  if (!PHOENIX_API_URL || !PHOENIX_API_KEY) {
    logger.error('PHOENIX_API_URL or PHOENIX_API_KEY not configured')
    return NextResponse.json({ error: 'Phoenix integration not configured' }, { status: 503 })
  }

  // FIX(review): validate path prefix to prevent SSRF via path traversal
  const cleanPath = phoenixPath.split('?')[0]
  if (!cleanPath.startsWith(ALLOWED_PATH_PREFIX) || cleanPath.includes('..') || cleanPath.includes('//')) {
    logger.warn({ phoenixPath }, 'Phoenix proxy: rejected invalid path')
    return NextResponse.json({ error: 'Invalid request path' }, { status: 400 })
  }

  const auth = requireRole(request, options.minRole ?? 'viewer')
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const url = `${PHOENIX_API_URL}${phoenixPath}`
  const method = request.method

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Internal-Key': PHOENIX_API_KEY,
    }

    // FIX(review): add timeout to prevent indefinite hangs
    const fetchOptions: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(10_000),
    }

    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      try {
        const body = await request.text()
        if (body) fetchOptions.body = body
      } catch {
        // No body
      }
    }

    const res = await fetch(url, fetchOptions)

    // FIX(review): handle non-JSON responses gracefully
    let data: unknown
    try {
      data = await res.json()
    } catch {
      logger.warn({ status: res.status, phoenixPath }, 'Phoenix API returned non-JSON response')
      return NextResponse.json({ error: 'Phoenix API returned invalid response' }, { status: 502 })
    }

    return NextResponse.json(data, { status: res.status })
  } catch (error) {
    // FIX(review): log only the path, not the full internal URL
    logger.error({ err: error, path: phoenixPath }, 'Phoenix API proxy error')
    return NextResponse.json(
      { error: 'Phoenix API unavailable' },
      { status: 502 }
    )
  }
}

/**
 * Build phoenix path with query params from the original request.
 */
export function withQuery(basePath: string, request: NextRequest): string {
  const { searchParams } = new URL(request.url)
  const qs = searchParams.toString()
  return qs ? `${basePath}?${qs}` : basePath
}
