-- Migration 000046: Fornecedores com estado ativo/inativo (arquivar)

ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_suppliers_org_active
  ON suppliers (organization_id, active);
