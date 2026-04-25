-- Seed Instagram channels for wolteruz brand
-- This enables dynamic webhook routing via the channels table

INSERT INTO channels (brand_id, channel_type, enabled, config)
SELECT id, 'instagram_comments', true, '{"instagram_account_id": "17841462348276269"}'::jsonb
FROM brands WHERE slug = 'wolteruz'
ON CONFLICT ON CONSTRAINT uk_channels_brand_type DO NOTHING;

INSERT INTO channels (brand_id, channel_type, enabled, config)
SELECT id, 'instagram_dm', true, '{"instagram_account_id": "17841462348276269"}'::jsonb
FROM brands WHERE slug = 'wolteruz'
ON CONFLICT ON CONSTRAINT uk_channels_brand_type DO NOTHING;

-- Add indexes for JSONB config lookups (used by /api/channels/resolve)
CREATE INDEX IF NOT EXISTS idx_channels_config_ig_account
ON channels USING gin ((config->'instagram_account_id'));
CREATE INDEX IF NOT EXISTS idx_channels_config_ig_business_account
ON channels USING gin ((config->'instagram_business_account_id'));
