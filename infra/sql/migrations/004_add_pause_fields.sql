-- Add pause persistence fields to conversations
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS paused_until TIMESTAMP WITH TIME ZONE;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS pause_reason TEXT;
