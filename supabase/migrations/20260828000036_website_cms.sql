-- Migration 000036: Website CMS (gestão completa de textos, secções, serviços, projetos e imagens do site público)
-- Isolamento estrito por organization_id e Row Level Security (RLS), seguindo o padrão X-Flow.

CREATE TABLE IF NOT EXISTS website_cms_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    content_json JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content_json) = 'object'),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_website_cms_configs_org UNIQUE (organization_id)
);

CREATE TABLE IF NOT EXISTS website_cms_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    filename TEXT NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 180),
    mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 4500000),
    width INTEGER CHECK (width IS NULL OR width > 0),
    height INTEGER CHECK (height IS NULL OR height > 0),
    alt_text TEXT NOT NULL DEFAULT '',
    data_base64 TEXT NOT NULL CHECK (char_length(data_base64) > 0),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_website_cms_assets_org_created
    ON website_cms_assets (organization_id, created_at DESC);

ALTER TABLE website_cms_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_cms_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_website_cms_configs ON website_cms_configs;
CREATE POLICY org_isolation_website_cms_configs ON website_cms_configs
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_website_cms_assets ON website_cms_assets;
CREATE POLICY org_isolation_website_cms_assets ON website_cms_assets
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON website_cms_configs TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON website_cms_assets TO xflow_app';
    END IF;
END $$;
