-- Migration 000047: Bloco de Notas (estilo Notas do iPhone) com pastas, checklist, afixadas e lixo (30 dias)
-- Isolamento estrito por organization_id + RLS.

CREATE TABLE IF NOT EXISTS note_folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_note_folders_org_profile
    ON note_folders (organization_id, profile_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    folder_id UUID REFERENCES note_folders(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    pinned_at TIMESTAMPTZ,
    is_shared BOOLEAN NOT NULL DEFAULT FALSE,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_org_profile_active
    ON notes (organization_id, profile_id, deleted_at, pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_notes_org_folder
    ON notes (organization_id, folder_id)
    WHERE deleted_at IS NULL;

ALTER TABLE note_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_note_folders ON note_folders;
CREATE POLICY org_isolation_note_folders ON note_folders
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_notes ON notes;
CREATE POLICY org_isolation_notes ON notes
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON note_folders TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON notes TO xflow_app';
    END IF;
END $$;
