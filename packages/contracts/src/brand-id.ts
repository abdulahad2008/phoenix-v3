// ─── Branded Types for Brand Identifiers ────────────────────────────────────
//
// These opaque types prevent accidentally passing a slug where a UUID is
// expected (or vice-versa). The TypeScript compiler will reject mismatches
// at build time — the exact class of bug that caused the 2026-04-07 incident.
//
// Usage:
//   import { BrandUUID, BrandSlug, asBrandSlug, asBrandUUID } from "@phoenix/contracts";
//
//   function dbInsert(brandId: BrandUUID) { ... }
//   function fromWebhook(brandId: BrandSlug) { ... }
//
//   dbInsert(slug);  // ← compile error
//   fromWebhook(uuid);  // ← compile error

declare const __brand: unique symbol;

/** A brand identifier that is a UUID (database-facing). */
export type BrandUUID = string & { readonly [__brand]: "BrandUUID" };

/** A brand identifier that is a human-readable slug (webhook/config-facing). */
export type BrandSlug = string & { readonly [__brand]: "BrandSlug" };

/** Unresolved brand identifier — could be either UUID or slug. Used at API boundaries. */
export type BrandIdInput = BrandUUID | BrandSlug | (string & {});

// ─── Constructors ────────────────────────────────────────────────────────────
// These are runtime no-ops — they exist only to satisfy the type system at
// the boundary where raw strings enter the typed world.

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Assert a string is a BrandUUID. Throws if the string is not a valid UUID. */
export function asBrandUUID(value: string): BrandUUID {
  if (!UUID_REGEX.test(value)) {
    throw new TypeError(`Expected a UUID, got: "${value}"`);
  }
  return value as BrandUUID;
}

/** Assert a string is a BrandSlug (non-UUID identifier). */
export function asBrandSlug(value: string): BrandSlug {
  return value as BrandSlug;
}

/** Check if a string looks like a UUID. */
export function isUUID(value: string): value is BrandUUID {
  return UUID_REGEX.test(value);
}
