-- Migration 000050: Time Book por peça
-- Registo de tempos reais por peça/painel de cada ordem de trabalho
-- (cronómetro ou lançamento manual) + estado de cada peça.
-- Isolamento estrito por organization_id + RLS.

-- 1. Estado de cada peça numa obra (por fazer / em curso / concluída)
CREATE TABLE IF NOT EXISTS work_order_panels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    panel_code TEXT NOT NULL CHECK (panel_code ~ '^[a-z][a-z0-9_]{1,59}$'),
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    completed_at TIMESTAMPTZ,
    completed_by_name TEXT CHECK (completed_by_name IS NULL OR char_length(completed_by_name) <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_work_order_panels_wo_panel UNIQUE (work_order_id, panel_code),
    CONSTRAINT ck_work_order_panels_completed CHECK (
        (status = 'completed' AND completed_at IS NOT NULL)
        OR (status = 'in_progress' AND completed_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_work_order_panels_org_status
    ON work_order_panels (organization_id, status);

-- 2. Registos de tempo por peça (cronómetro ou manual)
CREATE TABLE IF NOT EXISTS work_order_panel_time_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    panel_code TEXT NOT NULL CHECK (panel_code ~ '^[a-z][a-z0-9_]{1,59}$'),
    phase_key TEXT NOT NULL DEFAULT 'application' CHECK (phase_key IN (
        'prep_decontamination', 'disassembly', 'film_cutting', 'application',
        'assembly', 'thermal_cure', 'detailing_finish', 'quality_control'
    )),
    source TEXT NOT NULL CHECK (source IN ('timer', 'manual')),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    minutes NUMERIC(7,2),
    technician_name TEXT NOT NULL CHECK (char_length(technician_name) BETWEEN 1 AND 100),
    notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Cronómetro a correr: sem fim e sem minutos. Caso contrário, minutos reais > 0.
    CONSTRAINT ck_panel_time_running_or_measured CHECK (
        (source = 'timer' AND started_at IS NOT NULL AND ended_at IS NULL AND minutes IS NULL)
        OR (minutes IS NOT NULL AND minutes > 0 AND minutes <= 1440)
    ),
    CONSTRAINT ck_panel_time_order CHECK (
        ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at
    )
);

-- No máximo um cronómetro ativo por peça e obra.
CREATE UNIQUE INDEX IF NOT EXISTS uq_panel_time_running_timer
    ON work_order_panel_time_entries (work_order_id, panel_code)
    WHERE source = 'timer' AND ended_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_panel_time_org_wo
    ON work_order_panel_time_entries (organization_id, work_order_id);

CREATE INDEX IF NOT EXISTS idx_panel_time_wo_panel
    ON work_order_panel_time_entries (work_order_id, panel_code);

ALTER TABLE work_order_panels ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_order_panel_time_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_work_order_panels ON work_order_panels;
CREATE POLICY org_isolation_work_order_panels ON work_order_panels
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_work_order_panel_time_entries ON work_order_panel_time_entries;
CREATE POLICY org_isolation_work_order_panel_time_entries ON work_order_panel_time_entries
    FOR ALL
    USING (organization_id = current_organization_id())
    WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON work_order_panels TO xflow_app';
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON work_order_panel_time_entries TO xflow_app';
    END IF;
END $$;
