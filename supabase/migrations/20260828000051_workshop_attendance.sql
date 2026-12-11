-- Migration 000051: Picar o ponto (presença na oficina)
-- Registo de entradas e saídas na oficina para comparar tempo presencial vs. tempo nas peças.
-- Isolamento estrito por organization_id + RLS.

CREATE TABLE IF NOT EXISTS workshop_time_clock_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    person_name TEXT NOT NULL CHECK (char_length(person_name) BETWEEN 1 AND 100),
    clock_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    clock_out_at TIMESTAMPTZ,
    minutes NUMERIC(7,2),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_clock_open_or_closed CHECK (
        (clock_out_at IS NULL AND minutes IS NULL)
        OR (clock_out_at IS NOT NULL AND clock_out_at >= clock_in_at AND minutes IS NOT NULL AND minutes >= 0 AND minutes <= 1440)
    )
);

-- No máximo um turno aberto por pessoa/organização.
CREATE UNIQUE INDEX IF NOT EXISTS uq_workshop_clock_open_profile
    ON workshop_time_clock_entries (organization_id, profile_id)
    WHERE clock_out_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_workshop_clock_org_profile_in
    ON workshop_time_clock_entries (organization_id, profile_id, clock_in_at DESC);

ALTER TABLE workshop_time_clock_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_workshop_time_clock_entries ON workshop_time_clock_entries;
CREATE POLICY org_isolation_workshop_time_clock_entries ON workshop_time_clock_entries
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON workshop_time_clock_entries TO xflow_app';
    END IF;
END $$;
