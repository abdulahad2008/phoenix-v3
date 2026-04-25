-- Migration 008: Add vector embeddings column for semantic product search
-- Requires pgvector extension

BEGIN;

-- Enable pgvector (must be installed on the PostgreSQL instance)
CREATE EXTENSION IF NOT EXISTS vector;

-- Add embedding column (1536 dimensions for text-embedding-3-small)
ALTER TABLE products ADD COLUMN IF NOT EXISTS embedding vector(1536);

-- Create vector similarity index (IVFFlat for fast approximate search)
-- Note: index creation requires at least some rows to exist
-- Use cosine distance for text similarity
CREATE INDEX IF NOT EXISTS idx_products_embedding
    ON products USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 10);

-- Add a text column for the combined search text that was embedded
ALTER TABLE products ADD COLUMN IF NOT EXISTS search_text TEXT;

COMMIT;
