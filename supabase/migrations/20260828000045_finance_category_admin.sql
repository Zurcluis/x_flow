-- Migration 000045: Gestão de categorias de movimentos (desativar em vez de apagar)

ALTER TABLE transaction_categories
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_transaction_categories_org_active
  ON transaction_categories (organization_id, active);
