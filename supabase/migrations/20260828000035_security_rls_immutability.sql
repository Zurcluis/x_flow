-- Migração 0035: Endurecimento de políticas RLS, imutabilidade de ledgers e grants explícitos

-- 1. Função reutilizável de imutabilidade para tabelas append-only
CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Imutável: este registo (%) não pode ser alterado nem eliminado.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_material_movements_immutable ON material_movements;
CREATE TRIGGER trg_material_movements_immutable
  BEFORE UPDATE OR DELETE ON material_movements
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

DROP TRIGGER IF EXISTS trg_transactions_immutable ON transactions;
CREATE TRIGGER trg_transactions_immutable
  BEFORE UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

DROP TRIGGER IF EXISTS trg_quote_events_immutable ON quote_events;
CREATE TRIGGER trg_quote_events_immutable
  BEFORE UPDATE OR DELETE ON quote_events
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

-- 2. Proteger integridade referencial do ledger de stock
ALTER TABLE material_movements
  DROP CONSTRAINT IF EXISTS material_movements_material_id_fkey;
ALTER TABLE material_movements
  ADD CONSTRAINT material_movements_material_id_fkey
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT;

-- 3. Imutabilidade de orçamentos aprovados e bloqueio de eliminação de não-rascunhos
CREATE OR REPLACE FUNCTION guard_quotes_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Apenas orçamentos em rascunho podem ser eliminados.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'approved' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.quote_number IS DISTINCT FROM OLD.quote_number
       OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id
       OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.selected_option_id IS DISTINCT FROM OLD.selected_option_id
       OR NEW.public_token IS DISTINCT FROM OLD.public_token
       OR NEW.notes IS DISTINCT FROM OLD.notes THEN
      RAISE EXCEPTION 'Orçamento aprovado é imutável (apenas campos de sinal podem ser atualizados).';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_quotes_guard_mutation ON quotes;
CREATE TRIGGER trg_quotes_guard_mutation
  BEFORE UPDATE OR DELETE ON quotes
  FOR EACH ROW EXECUTE FUNCTION guard_quotes_mutation();

-- 4. Restringir auth_sessions (substituir USING (true) por âmbito de sessão/perfil)
DROP POLICY IF EXISTS auth_sessions_any ON auth_sessions;
DROP POLICY IF EXISTS auth_sessions_select ON auth_sessions;
DROP POLICY IF EXISTS auth_sessions_insert ON auth_sessions;
DROP POLICY IF EXISTS auth_sessions_update ON auth_sessions;

CREATE POLICY auth_sessions_select ON auth_sessions
  FOR SELECT
  USING (
    token_hash = current_setting('app.session_token_hash', true)
    OR profile_id::text = current_setting('app.current_profile_id', true)
  );

CREATE POLICY auth_sessions_insert ON auth_sessions
  FOR INSERT
  WITH CHECK (
    profile_id::text = current_setting('app.current_profile_id', true)
  );

CREATE POLICY auth_sessions_update ON auth_sessions
  FOR UPDATE
  USING (
    token_hash = current_setting('app.session_token_hash', true)
    OR profile_id::text = current_setting('app.current_profile_id', true)
  );

-- 5. Separar leitura pública por token de escritas autenticadas
DROP POLICY IF EXISTS org_isolation_organizations ON organizations;
CREATE POLICY organizations_select ON organizations
  FOR SELECT
  USING (
    id = current_organization_id()
    OR slug = current_setting('app.bootstrap_org_slug', true)
  );
CREATE POLICY organizations_write ON organizations
  FOR UPDATE
  USING (id = current_organization_id())
  WITH CHECK (id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_organization_settings ON organization_settings;
CREATE POLICY organization_settings_select ON organization_settings
  FOR SELECT
  USING (
    organization_id = current_organization_id()
    OR organization_id IN (
      SELECT organization_id FROM quotes
      WHERE public_token = current_setting('app.public_token', true)
      UNION
      SELECT organization_id FROM deliveries
      WHERE token = current_setting('app.public_token', true)
    )
  );
CREATE POLICY organization_settings_write ON organization_settings
  FOR ALL
  USING (organization_id = current_organization_id())
  WITH CHECK (organization_id = current_organization_id());

DROP POLICY IF EXISTS org_isolation_quote_cost_lines ON quote_cost_lines;
CREATE POLICY org_isolation_quote_cost_lines ON quote_cost_lines
  FOR ALL
  USING (organization_id = current_organization_id())
  WITH CHECK (organization_id = current_organization_id());

-- 6. Grants explícitos para xflow_app (pricing + treasury) e revogação de UPDATE/DELETE em ledgers
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      pricing_policies, pricing_expense_items, pricing_formulas,
      pricing_formula_versions, suppliers, supplier_services,
      consumable_kits, quote_service_lines, quote_cost_lines,
      transaction_categories, bank_accounts, recurring_rules
      TO xflow_app;
    GRANT SELECT, INSERT ON quote_pricing_snapshots, material_movements, transactions, quote_events TO xflow_app;
    REVOKE UPDATE, DELETE ON quote_pricing_snapshots, material_movements, transactions, quote_events FROM xflow_app;
    REVOKE DELETE ON auth_sessions FROM xflow_app;
  END IF;
END $$;
