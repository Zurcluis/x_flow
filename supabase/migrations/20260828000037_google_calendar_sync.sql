-- Migration 000037: Sincronização Bidirecional Google Calendar (via Composio)
-- Guarda contas ligadas, mapeamentos de marcações <-> eventos Google e eventos externos
-- com isolamento estrito por organization_id e Row Level Security (RLS).

CREATE TABLE IF NOT EXISTS calendar_sync_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'composio' CHECK (provider IN ('composio')),
    external_account_id TEXT NOT NULL CHECK (char_length(external_account_id) BETWEEN 1 AND 160),
    display_handle TEXT NOT NULL CHECK (char_length(display_handle) BETWEEN 1 AND 200),
    selected_calendar_id TEXT NOT NULL DEFAULT 'primary' CHECK (char_length(selected_calendar_id) BETWEEN 1 AND 255),
    selected_calendar_name TEXT,
    sync_token TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'needs_reauth', 'paused')),
    last_synced_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_calendar_sync_accounts_org_provider UNIQUE (organization_id, provider)
);

CREATE TABLE IF NOT EXISTS external_calendar_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'composio_google' CHECK (provider IN ('composio_google')),
    calendar_id TEXT NOT NULL CHECK (char_length(calendar_id) BETWEEN 1 AND 255),
    external_event_id TEXT NOT NULL CHECK (char_length(external_event_id) BETWEEN 1 AND 255),
    external_etag TEXT,
    html_link TEXT,
    last_synced_hash TEXT,
    sync_status TEXT NOT NULL DEFAULT 'synced' CHECK (sync_status IN ('synced', 'pending', 'error', 'conflict')),
    last_error TEXT,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_external_calendar_links_appointment UNIQUE (organization_id, appointment_id),
    CONSTRAINT uq_external_calendar_links_external UNIQUE (organization_id, calendar_id, external_event_id)
);

CREATE INDEX IF NOT EXISTS idx_external_calendar_links_org_status
    ON external_calendar_links (organization_id, sync_status);

CREATE TABLE IF NOT EXISTS external_calendar_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    sync_account_id UUID REFERENCES calendar_sync_accounts(id) ON DELETE SET NULL,
    calendar_id TEXT NOT NULL CHECK (char_length(calendar_id) BETWEEN 1 AND 255),
    external_event_id TEXT NOT NULL CHECK (char_length(external_event_id) BETWEEN 1 AND 255),
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    all_day BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'tentative', 'cancelled')),
    html_link TEXT,
    external_etag TEXT,
    external_updated_at TIMESTAMPTZ,
    linked_appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    sync_status TEXT NOT NULL DEFAULT 'synced' CHECK (sync_status IN ('synced', 'pending', 'error')),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_external_calendar_events_org_cal_ext UNIQUE (organization_id, calendar_id, external_event_id)
);

CREATE INDEX IF NOT EXISTS idx_external_calendar_events_org_time
    ON external_calendar_events (organization_id, start_time, end_time);

ALTER TABLE calendar_sync_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_calendar_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_calendar_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_calendar_sync_accounts ON calendar_sync_accounts;
CREATE POLICY org_isolation_calendar_sync_accounts ON calendar_sync_accounts
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_external_calendar_links ON external_calendar_links;
CREATE POLICY org_isolation_external_calendar_links ON external_calendar_links
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_external_calendar_events ON external_calendar_events;
CREATE POLICY org_isolation_external_calendar_events ON external_calendar_events
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON calendar_sync_accounts TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON external_calendar_links TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON external_calendar_events TO xflow_app';
    END IF;
END $$;
