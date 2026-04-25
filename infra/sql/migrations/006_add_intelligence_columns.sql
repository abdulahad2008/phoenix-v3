-- Migration 006: Add intelligence columns for AMT Phase 4
-- Adds per-message sentiment tracking and per-conversation intelligence aggregates

BEGIN;

-- ============================================================================
-- 1. PER-MESSAGE SENTIMENT
-- ============================================================================
-- sentiment: raw score from -1.0 (very negative) to +1.0 (very positive)
-- sentiment_label: human-readable label for filtering
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sentiment NUMERIC(4,3);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sentiment_label VARCHAR(10)
    CHECK (sentiment_label IN ('positive', 'negative', 'neutral'));

-- ============================================================================
-- 2. PER-CONVERSATION INTELLIGENCE AGGREGATES
-- ============================================================================
-- sentiment_avg: running average of all customer message sentiments
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS sentiment_avg NUMERIC(4,3);

-- purchase_intent: latest purchase intent score (0.0 to 1.0)
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS purchase_intent NUMERIC(4,3);

-- sentiment_trajectory: array of last N sentiment scores for trend detection
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS sentiment_trajectory NUMERIC(4,3)[] DEFAULT '{}';

-- ============================================================================
-- 3. INDEXES
-- ============================================================================
-- High-value lead filtering (conversations with purchase_intent > 0.5)
CREATE INDEX IF NOT EXISTS idx_conv_purchase_intent
    ON conversations(brand_id, purchase_intent DESC NULLS LAST)
    WHERE purchase_intent > 0.5;

-- Sentiment analytics aggregation
CREATE INDEX IF NOT EXISTS idx_msg_sentiment
    ON messages(conversation_id, sentiment)
    WHERE sentiment IS NOT NULL;

-- Sentiment label distribution queries
CREATE INDEX IF NOT EXISTS idx_msg_sentiment_label
    ON messages(sentiment_label)
    WHERE sentiment_label IS NOT NULL;

COMMIT;
