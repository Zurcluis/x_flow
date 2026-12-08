-- Migration 000049: Centro de Leads Unificado (Meta Lead Ads + Website + Inbox)
-- Isolamento estrito por organization_id + RLS + ledger imutável de atividades.

CREATE TABLE IF NOT EXISTS lead_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('meta_lead_ads', 'website', 'inbox')),
    external_source_id TEXT NOT NULL CHECK (char_length(external_source_id) BETWEEN 1 AND 160),
    display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 200),
    page_id TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'error')),
    last_synced_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_lead_sources_org_provider_ext UNIQUE (organization_id, provider, external_source_id)
);

CREATE TABLE IF NOT EXISTS leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    reference TEXT NOT NULL CHECK (char_length(reference) BETWEEN 3 AND 64),
    source_channel TEXT NOT NULL CHECK (
        source_channel IN ('meta_lead_ad', 'website', 'instagram_dm', 'gmail', 'manual')
    ),
    external_lead_id TEXT NOT NULL CHECK (char_length(external_lead_id) BETWEEN 1 AND 200),
    lead_source_id UUID REFERENCES lead_sources(id) ON DELETE SET NULL,
    website_lead_id UUID REFERENCES website_leads(id) ON DELETE SET NULL,
    inbox_thread_id UUID REFERENCES inbox_threads(id) ON DELETE SET NULL,
    platform TEXT CHECK (platform IS NULL OR platform IN ('fb', 'ig', 'web', 'email', 'other')),
    campaign_name TEXT,
    adset_name TEXT,
    ad_id TEXT,
    ad_name TEXT,
    form_id TEXT,
    form_name TEXT,
    vehicle_text TEXT NOT NULL DEFAULT '',
    vehicle_make TEXT,
    vehicle_model TEXT,
    vehicle_year INTEGER CHECK (vehicle_year IS NULL OR vehicle_year BETWEEN 1900 AND 2100),
    service_requested TEXT NOT NULL DEFAULT 'advice',
    urgency_window TEXT NOT NULL DEFAULT 'unknown' CHECK (
        urgency_window IN ('este_mes', '1_3_meses', 'avaliar', 'unknown')
    ),
    qualification_answers JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (
        jsonb_typeof(qualification_answers) = 'object'
    ),
    contact_name TEXT NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 160),
    contact_email TEXT,
    contact_phone TEXT,
    phone_normalized TEXT,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'new' CHECK (
        status IN ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam', 'duplicate')
    ),
    priority_score INTEGER NOT NULL DEFAULT 50 CHECK (priority_score BETWEEN 0 AND 100),
    first_response_at TIMESTAMPTZ,
    lost_reason TEXT,
    notes TEXT,
    assigned_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    converted_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    converted_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    converted_quote_id UUID REFERENCES quotes(id) ON DELETE SET NULL,
    lead_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_leads_org_source_ext UNIQUE (organization_id, source_channel, external_lead_id),
    CONSTRAINT uq_leads_org_reference UNIQUE (organization_id, reference)
);

CREATE INDEX IF NOT EXISTS idx_leads_org_status_created
    ON leads (organization_id, status, lead_created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_org_created
    ON leads (organization_id, lead_created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_org_phone_norm
    ON leads (organization_id, phone_normalized)
    WHERE phone_normalized IS NOT NULL AND phone_normalized <> '';

CREATE INDEX IF NOT EXISTS idx_leads_org_email_lower
    ON leads (organization_id, lower(contact_email))
    WHERE contact_email IS NOT NULL AND contact_email <> '';

CREATE INDEX IF NOT EXISTS idx_leads_org_website_lead
    ON leads (organization_id, website_lead_id)
    WHERE website_lead_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS lead_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    actor_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    activity_type TEXT NOT NULL CHECK (
        activity_type IN (
            'created',
            'status_changed',
            'whatsapp_opened',
            'note_added',
            'converted_customer',
            'converted_quote',
            'synced'
        )
    ),
    summary TEXT NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 500),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead_created
    ON lead_activities (lead_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_lead_activities_immutable ON lead_activities;
CREATE TRIGGER trg_lead_activities_immutable
    BEFORE UPDATE OR DELETE ON lead_activities
    FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

ALTER TABLE lead_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_lead_sources ON lead_sources;
CREATE POLICY org_isolation_lead_sources ON lead_sources
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_leads ON leads;
CREATE POLICY org_isolation_leads ON leads
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_lead_activities ON lead_activities;
CREATE POLICY org_isolation_lead_activities ON lead_activities
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON lead_sources TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON leads TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT ON lead_activities TO xflow_app';
        EXECUTE 'REVOKE UPDATE, DELETE ON lead_activities FROM xflow_app';
    END IF;
END $$;

-- Backfill idempotente das website_leads existentes para o Centro de Leads
INSERT INTO leads (
    organization_id,
    reference,
    source_channel,
    external_lead_id,
    website_lead_id,
    platform,
    vehicle_text,
    service_requested,
    urgency_window,
    contact_name,
    contact_email,
    contact_phone,
    phone_normalized,
    message,
    status,
    priority_score,
    first_response_at,
    lost_reason,
    notes,
    converted_customer_id,
    converted_vehicle_id,
    converted_quote_id,
    lead_created_at,
    created_at,
    updated_at
)
SELECT
    wl.organization_id,
    wl.reference,
    'website',
    wl.id::text,
    wl.id,
    'web',
    COALESCE(wl.vehicle_info, ''),
    COALESCE(wl.service_requested, 'advice'),
    'unknown',
    wl.customer_name,
    NULLIF(trim(wl.customer_email), ''),
    NULLIF(trim(wl.customer_phone), ''),
    NULLIF(
        CASE
            WHEN length(regexp_replace(COALESCE(wl.customer_phone, ''), '\D', '', 'g')) >= 11
                 AND regexp_replace(COALESCE(wl.customer_phone, ''), '\D', '', 'g') LIKE '351%'
            THEN substr(regexp_replace(COALESCE(wl.customer_phone, ''), '\D', '', 'g'), 4)
            ELSE regexp_replace(COALESCE(wl.customer_phone, ''), '\D', '', 'g')
        END,
        ''
    ),
    wl.message,
    CASE
        WHEN wl.converted_quote_id IS NOT NULL THEN 'quoted'
        WHEN wl.converted_customer_id IS NOT NULL AND wl.status = 'new' THEN 'qualified'
        ELSE wl.status
    END,
    CASE WHEN COALESCE(trim(wl.customer_phone), '') <> '' THEN 70 ELSE 55 END,
    wl.first_response_at,
    wl.lost_reason,
    wl.notes,
    wl.converted_customer_id,
    wl.converted_vehicle_id,
    wl.converted_quote_id,
    wl.created_at,
    wl.created_at,
    wl.updated_at
FROM website_leads wl
ON CONFLICT (organization_id, source_channel, external_lead_id) DO NOTHING;
