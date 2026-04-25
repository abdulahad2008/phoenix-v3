-- 011_create_agents_table.sql
-- Create agents table for tracking pipeline agents per brand

CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL DEFAULT 'unnamed-agent',
  type VARCHAR(50) NOT NULL DEFAULT 'pipeline',
  config JSONB DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_brand_id ON agents(brand_id);
CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);
