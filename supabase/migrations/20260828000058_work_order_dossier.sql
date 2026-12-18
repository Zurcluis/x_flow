-- Migration 000058: Ficha da Obra (material, fornecedor, resumo, notas, valores manuais e comentários)
-- Isolamento estrito por organization_id + RLS.

ALTER TABLE work_orders
  ADD COLUMN IF NOT EXISTS material_category VARCHAR(40)
    CHECK (material_category IS NULL OR material_category IN (
      'ppf_gloss', 'ppf_matte', 'color_ppf', 'cast_vinyl',
      'chrome_delete', 'detailing', 'tint', 'other'
    )),
  ADD COLUMN IF NOT EXISTS supplier_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS work_done_summary TEXT,
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS agreed_price_with_vat NUMERIC(10, 2)
    CHECK (agreed_price_with_vat IS NULL OR agreed_price_with_vat >= 0),
  ADD COLUMN IF NOT EXISTS estimated_cost_manual NUMERIC(10, 2)
    CHECK (estimated_cost_manual IS NULL OR estimated_cost_manual >= 0);

CREATE TABLE IF NOT EXISTS work_order_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  author_profile_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  author_name VARCHAR(100) NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_order_comments_org_wo_created
  ON work_order_comments (organization_id, work_order_id, created_at DESC);

ALTER TABLE work_order_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_isolation_work_order_comments ON work_order_comments;
CREATE POLICY org_isolation_work_order_comments ON work_order_comments
  FOR ALL
  USING (organization_id = current_organization_id())
  WITH CHECK (organization_id = current_organization_id());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON work_order_comments TO xflow_app;
  END IF;
END $$;
