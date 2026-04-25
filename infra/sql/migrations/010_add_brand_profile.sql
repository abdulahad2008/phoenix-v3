-- 010_add_brand_profile.sql
-- Add JSONB profile column to brands table for full brand profile data
-- Separate from operational 'config' column which stores channels/llm/trust settings

ALTER TABLE brands ADD COLUMN IF NOT EXISTS profile JSONB DEFAULT '{}';

-- Index for querying profile fields (e.g. filtering by category)
CREATE INDEX IF NOT EXISTS idx_brands_profile_gin ON brands USING gin (profile);

COMMENT ON COLUMN brands.profile IS 'Full brand profile (identity, contact, voice, products, etc.) per brand-profile-schema.json v1.0.0';
