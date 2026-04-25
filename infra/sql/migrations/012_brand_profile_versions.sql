-- 012_brand_profile_versions.sql
CREATE TABLE IF NOT EXISTS brand_profile_versions (
  id SERIAL PRIMARY KEY,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  profile JSONB NOT NULL,
  published_by TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_id, version)
);

CREATE INDEX IF NOT EXISTS idx_brand_profile_versions_brand ON brand_profile_versions(brand_id);
