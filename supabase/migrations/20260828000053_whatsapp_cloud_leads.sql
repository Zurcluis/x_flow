-- Migration 000053: WhatsApp Cloud API integrada no Centro de Leads (/leads)
-- Isolamento estrito por organization_id + RLS + histórico de mensagens por lead.

ALTER TABLE lead_sources DROP CONSTRAINT IF EXISTS lead_sources_provider_check;
ALTER TABLE lead_sources
    ADD CONSTRAINT lead_sources_provider_check
    CHECK (provider IN ('meta_lead_ads', 'website', 'inbox', 'whatsapp_cloud'));

ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_source_channel_check;
ALTER TABLE leads
    ADD CONSTRAINT leads_source_channel_check
    CHECK (source_channel IN ('meta_lead_ad', 'website', 'instagram_dm', 'gmail', 'whatsapp', 'manual'));

ALTER TABLE lead_activities DROP CONSTRAINT IF EXISTS lead_activities_activity_type_check;
ALTER TABLE lead_activities
    ADD CONSTRAINT lead_activities_activity_type_check
    CHECK (
        activity_type IN (
            'created',
            'status_changed',
            'whatsapp_opened',
            'whatsapp_sent',
            'whatsapp_received',
            'note_added',
            'converted_customer',
            'converted_quote',
            'synced'
        )
    );

CREATE TABLE IF NOT EXISTS lead_whatsapp_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    wa_message_id TEXT,
    phone_number_id TEXT,
    wa_contact_phone TEXT NOT NULL CHECK (char_length(wa_contact_phone) BETWEEN 3 AND 40),
    direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    message_type TEXT NOT NULL DEFAULT 'text' CHECK (char_length(message_type) BETWEEN 1 AND 40),
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('received', 'sent', 'delivered', 'read', 'failed')),
    error_message TEXT,
    sent_by_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw_payload) = 'object'),
    message_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_whatsapp_messages_org_lead_ts
    ON lead_whatsapp_messages (organization_id, lead_id, message_timestamp ASC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_whatsapp_messages_org_wamid
    ON lead_whatsapp_messages (organization_id, wa_message_id)
    WHERE wa_message_id IS NOT NULL;

ALTER TABLE lead_whatsapp_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_lead_whatsapp_messages ON lead_whatsapp_messages;
CREATE POLICY org_isolation_lead_whatsapp_messages ON lead_whatsapp_messages
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON lead_whatsapp_messages TO xflow_app';
    END IF;
END $$;
