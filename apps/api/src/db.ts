import pg from "pg";
import type { BrandUUID } from "@phoenix/contracts";

let pool: pg.Pool | null = null;

// FIX(review): removed hardcoded credentials — now throws if POSTGRES_URL not set
export function getPool(): pg.Pool {
  if (!pool) {
    const url = process.env.POSTGRES_URL;
    if (!url) throw new Error("POSTGRES_URL environment variable is required");
    pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
  }
  return pool;
}

/** Returns true when POSTGRES_URL is set and DB queries should be used */
export function isDbAvailable(): boolean {
  return !!process.env.POSTGRES_URL;
}

export async function query<T extends pg.QueryResultRow>(text: string, params?: unknown[]): Promise<pg.QueryResult<T>> {
  return getPool().query<T>(text, params);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Resolve a brand identifier (UUID or slug) to a BrandUUID. Returns null if not found. */
export async function resolveBrandId(brandIdOrSlug: string): Promise<BrandUUID | null> {
  if (UUID_REGEX.test(brandIdOrSlug)) return brandIdOrSlug as BrandUUID;
  const result = await query("SELECT id FROM brands WHERE slug = $1", [brandIdOrSlug]);
  return result.rows.length > 0 ? (result.rows[0].id as BrandUUID) : null;
}
