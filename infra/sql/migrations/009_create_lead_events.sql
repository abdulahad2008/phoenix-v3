-- Lead events table: source of truth for qualification events and Sheets sync tracking
-- Each row records a lead lifecycle event (qualified, stage change, temperature change, etc.)
-- synced_to_sheets flag enables retry if Sheets API is unavailable

CREATE TABLE lead_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    ig_user_id VARCHAR(200) NOT NULL,
    lead_key VARCHAR(300) NOT NULL,
    event_type VARCHAR(50) NOT NULL CHECK (
        event_type IN ('qualified', 'stage_changed', 'temperature_changed', 'escalated', 'objection_raised', 'contact_shared')
    ),
    stage_from VARCHAR(30),
    stage_to VARCHAR(30),
    temperature VARCHAR(10),
    detail JSONB,
    synced_to_sheets BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_lead_events_unsynced
    ON lead_events(synced_to_sheets) WHERE NOT synced_to_sheets;

CREATE INDEX idx_lead_events_lead_key
    ON lead_events(lead_key, created_at DESC);

CREATE INDEX idx_lead_events_brand
    ON lead_events(brand_id, created_at DESC);
