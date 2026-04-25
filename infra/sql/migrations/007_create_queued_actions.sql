-- Migration 007: Create queued_actions table for Proactive Queue (AMT Phase 5)
-- Operators review AI-suggested actions (follow-ups, upsells, re-engagements)

BEGIN;

CREATE TABLE IF NOT EXISTS queued_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    action_type VARCHAR(30) NOT NULL CHECK (
        action_type IN ('followup', 'upsell', 'reengagement', 'cart_recovery', 'birthday', 'custom')
    ),
    proposed_message TEXT NOT NULL,
    reason TEXT NOT NULL,
    confidence NUMERIC(4,3) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    expected_outcome TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (
        status IN ('pending', 'approved', 'rejected', 'sent', 'expired')
    ),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    metadata JSONB DEFAULT '{}'
);

-- Operator dashboard: list pending actions per brand
CREATE INDEX idx_qa_brand_status ON queued_actions(brand_id, status)
    WHERE status = 'pending';

-- Conversation context: find actions for a conversation
CREATE INDEX idx_qa_conversation ON queued_actions(conversation_id);

-- Expiry cleanup: find expired pending actions
CREATE INDEX idx_qa_expires ON queued_actions(expires_at)
    WHERE status = 'pending';

-- Execution worker: find approved actions ready to send
CREATE INDEX idx_qa_approved ON queued_actions(status, created_at)
    WHERE status = 'approved';

COMMIT;
