-- Initial PostgreSQL schema migration for AI agent platform
-- Creates all core tables with constraints and indexes

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. BRANDS TABLE
-- ============================================================================
CREATE TABLE brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(200),
    config JSONB DEFAULT '{}',
    trust_level SMALLINT DEFAULT 1 CHECK (trust_level >= 1 AND trust_level <= 4),
    approved_count INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
    daily_budget DECIMAL(10, 2) DEFAULT 5.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_brands_slug ON brands(slug);
CREATE INDEX idx_brands_status ON brands(status);


-- ============================================================================
-- 2. CHANNELS TABLE
-- ============================================================================
CREATE TABLE channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    channel_type VARCHAR(30) NOT NULL CHECK (
        channel_type IN ('instagram_comments', 'instagram_dm', 'telegram', 'whatsapp', 'web_widget')
    ),
    enabled BOOLEAN DEFAULT TRUE,
    config JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_channels_brand_type UNIQUE (brand_id, channel_type)
);

CREATE INDEX idx_channels_brand ON channels(brand_id);
CREATE INDEX idx_channels_type ON channels(channel_type);


-- ============================================================================
-- 3. USERS TABLE
-- ============================================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- FIX(review): email and password_hash must be NOT NULL; added updated_at column
    email VARCHAR(200) UNIQUE NOT NULL,
    password_hash VARCHAR(200) NOT NULL,
    role VARCHAR(20) DEFAULT 'viewer' CHECK (role IN ('viewer', 'manager', 'admin')),
    name VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);


-- ============================================================================
-- 4. CONVERSATIONS TABLE
-- ============================================================================
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    external_user_id VARCHAR(200),
    channel VARCHAR(30),
    status VARCHAR(30) DEFAULT 'open' CHECK (
        status IN ('open', 'ai_active', 'awaiting_human', 'human_active', 'paused', 'closed')
    ),
    owner_type VARCHAR(10) DEFAULT 'ai' CHECK (owner_type IN ('ai', 'human')),
    ai_paused BOOLEAN DEFAULT FALSE,
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    lead_score SMALLINT DEFAULT 0,
    sales_stage VARCHAR(30),
    summary TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_conv_brand_status ON conversations(brand_id, status);
CREATE INDEX idx_conv_awaiting ON conversations(brand_id, assigned_to)
    WHERE status = 'awaiting_human';
CREATE INDEX idx_conv_created ON conversations(brand_id, created_at DESC);
CREATE INDEX idx_conv_assigned ON conversations(assigned_to);


-- ============================================================================
-- 5. MESSAGES TABLE
-- ============================================================================
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_type VARCHAR(10) CHECK (sender_type IN ('ai', 'human', 'system')),
    content TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_msg_conv ON messages(conversation_id, created_at DESC);
CREATE INDEX idx_msg_sender ON messages(conversation_id, sender_type);


-- ============================================================================
-- 6. TRACES TABLE
-- ============================================================================
CREATE TABLE traces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trace_id VARCHAR(64),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    pipeline VARCHAR(30),
    step VARCHAR(30),
    model VARCHAR(100),
    input_tokens INTEGER,
    output_tokens INTEGER,
    cost_usd DECIMAL(10, 6),
    latency_ms INTEGER NOT NULL,
    quality_score SMALLINT,
    guard_approved BOOLEAN,
    error TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_traces_brand_time ON traces(brand_id, created_at DESC);
CREATE INDEX idx_traces_cost ON traces(brand_id, cost_usd DESC)
    WHERE cost_usd > 0.03;
CREATE INDEX idx_traces_trace_id ON traces(trace_id);
CREATE INDEX idx_traces_pipeline ON traces(pipeline);


-- ============================================================================
-- 7. AUDIT_LOG TABLE
-- ============================================================================
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100),
    resource_type VARCHAR(50),
    resource_id UUID,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_time ON audit_log(created_at DESC);
CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_audit_resource ON audit_log(resource_type, resource_id);


-- ============================================================================
-- 8. DLQ_JOBS TABLE (Dead Letter Queue)
-- ============================================================================
CREATE TABLE dlq_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(100),
    payload JSONB,
    error_type VARCHAR(20) CHECK (error_type IN ('transient', 'permanent')),
    error_message TEXT,
    retry_count SMALLINT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending' CHECK (
        status IN ('pending', 'retrying', 'human_review', 'archived')
    ),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_dlq_status ON dlq_jobs(status);
CREATE INDEX idx_dlq_event_type ON dlq_jobs(event_type);
CREATE INDEX idx_dlq_created ON dlq_jobs(created_at DESC);


-- ============================================================================
-- Additional utility indexes for common query patterns
-- ============================================================================
CREATE INDEX idx_conversations_external_user ON conversations(brand_id, external_user_id);
CREATE INDEX idx_channels_enabled ON channels(enabled);


-- ============================================================================
-- FIX(review): auto-update updated_at on row modification
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = CURRENT_TIMESTAMP; RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_brands_updated BEFORE UPDATE ON brands FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_channels_updated BEFORE UPDATE ON channels FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_conversations_updated BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
