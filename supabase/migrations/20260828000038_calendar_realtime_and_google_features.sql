-- Migration 000038: Campos completos Google Calendar + Canal Push Watch (Tempo Real)

ALTER TABLE calendar_sync_accounts
    ADD COLUMN IF NOT EXISTS watch_channel_id TEXT,
    ADD COLUMN IF NOT EXISTS watch_resource_id TEXT,
    ADD COLUMN IF NOT EXISTS watch_token_hash TEXT,
    ADD COLUMN IF NOT EXISTS watch_expiration TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS watch_address TEXT;

CREATE INDEX IF NOT EXISTS idx_calendar_sync_accounts_watch_channel
    ON calendar_sync_accounts (watch_channel_id)
    WHERE watch_channel_id IS NOT NULL;

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS location TEXT,
    ADD COLUMN IF NOT EXISTS color_id VARCHAR(4),
    ADD COLUMN IF NOT EXISTS recurrence_rule TEXT,
    ADD COLUMN IF NOT EXISTS attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS reminders JSONB,
    ADD COLUMN IF NOT EXISTS transparency VARCHAR(16) NOT NULL DEFAULT 'opaque',
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(16) NOT NULL DEFAULT 'default',
    ADD COLUMN IF NOT EXISTS meet_link TEXT,
    ADD COLUMN IF NOT EXISTS create_meet_room BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE external_calendar_events
    ADD COLUMN IF NOT EXISTS color_id VARCHAR(4),
    ADD COLUMN IF NOT EXISTS recurrence_rule TEXT,
    ADD COLUMN IF NOT EXISTS attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS reminders JSONB,
    ADD COLUMN IF NOT EXISTS transparency VARCHAR(16) NOT NULL DEFAULT 'opaque',
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(16) NOT NULL DEFAULT 'default',
    ADD COLUMN IF NOT EXISTS meet_link TEXT,
    ADD COLUMN IF NOT EXISTS create_meet_room BOOLEAN NOT NULL DEFAULT FALSE;
