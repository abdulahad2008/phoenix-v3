-- 013_products_unique_constraint.sql
-- Add unique constraint for brand_id + name to enable upsert from publish
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_brand_name ON products(brand_id, name);
