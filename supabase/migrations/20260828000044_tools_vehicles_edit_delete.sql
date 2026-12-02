-- Migration 000044: Gestão de viaturas (arquivar/eliminar) e ferramentas (CRUD)

-- Viaturas: arquivar em vez de apagar (preserva histórico de orçamentos, marcações,
-- entregas, garantias e movimentos). As listas excluem arquivadas por defeito.
ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived'));

CREATE INDEX IF NOT EXISTS idx_vehicles_org_status
  ON vehicles (organization_id, status);

-- Ferramentas: auditoria de edição
ALTER TABLE tools
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
