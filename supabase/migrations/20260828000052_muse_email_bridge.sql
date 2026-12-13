-- Migration 000052: Ponte automática Muse <-> X-Flow via Email (etiqueta xflow)
-- Configuração de cadência por organização e registo idempotente de trocas.
-- Isolamento estrito por organization_id + RLS.

CREATE TABLE IF NOT EXISTS muse_email_configs (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    label_name TEXT NOT NULL DEFAULT 'xflow' CHECK (char_length(label_name) BETWEEN 1 AND 64),
    target_email TEXT NOT NULL DEFAULT 'xmotionwrap@gmail.com' CHECK (char_length(target_email) BETWEEN 3 AND 254),
    cadence_minutes INTEGER NOT NULL DEFAULT 60 CHECK (cadence_minutes IN (15, 30, 60, 120, 240, 1440)),
    send_briefing BOOLEAN NOT NULL DEFAULT TRUE,
    reply_to_requests BOOLEAN NOT NULL DEFAULT TRUE,
    workshop_hours_only BOOLEAN NOT NULL DEFAULT TRUE,
    last_briefing_at TIMESTAMPTZ,
    last_sync_at TIMESTAMPTZ,
    last_status TEXT CHECK (last_status IS NULL OR last_status IN ('ok', 'skipped', 'error')),
    last_summary TEXT CHECK (last_summary IS NULL OR char_length(last_summary) <= 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS muse_email_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    direction TEXT NOT NULL CHECK (direction IN ('outbound_briefing', 'inbound_reply')),
    gmail_message_id TEXT NOT NULL,
    gmail_thread_id TEXT,
    subject TEXT,
    summary TEXT,
    status TEXT NOT NULL CHECK (status IN ('sent', 'skipped', 'error')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_muse_email_logs_org_msg_dir
    ON muse_email_logs (organization_id, gmail_message_id, direction);

CREATE INDEX IF NOT EXISTS idx_muse_email_logs_org_created
    ON muse_email_logs (organization_id, created_at DESC);

ALTER TABLE muse_email_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE muse_email_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_muse_email_configs ON muse_email_configs;
CREATE POLICY org_isolation_muse_email_configs ON muse_email_configs
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_muse_email_logs ON muse_email_logs;
CREATE POLICY org_isolation_muse_email_logs ON muse_email_logs
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON muse_email_configs TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON muse_email_logs TO xflow_app';
    END IF;
END $$;
