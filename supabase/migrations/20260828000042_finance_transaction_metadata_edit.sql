-- Migration 000042: Edição de metadados de movimentos manuais (com auditoria)
-- Mantém o livro de caixa sem eliminação: só permite UPDATE de metadados em
-- movimentos manuais não anulados. Valor, data, contas, tipo e IVA continuam
-- imutáveis (correção por anulação + novo movimento). DELETE continua proibido.

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES profiles(id);

CREATE OR REPLACE FUNCTION guard_transactions_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Movimentos não podem ser eliminados; usa anulação (estorno).';
  END IF;

  IF OLD.source_type IS DISTINCT FROM 'manual'
     OR OLD.reversal_of_id IS NOT NULL
     OR EXISTS (SELECT 1 FROM transactions rv WHERE rv.reversal_of_id = OLD.id)
  THEN
    RAISE EXCEPTION 'Este movimento não pode ser editado.';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.occurred_at IS DISTINCT FROM OLD.occurred_at
     OR NEW.amount IS DISTINCT FROM OLD.amount
     OR NEW.bank_account_id IS DISTINCT FROM OLD.bank_account_id
     OR NEW.transfer_to_account_id IS DISTINCT FROM OLD.transfer_to_account_id
     OR NEW.vat_amount IS DISTINCT FROM OLD.vat_amount
     OR NEW.source_type IS DISTINCT FROM OLD.source_type
     OR NEW.source_id IS DISTINCT FROM OLD.source_id
     OR NEW.recurring_rule_id IS DISTINCT FROM OLD.recurring_rule_id
     OR NEW.period_key IS DISTINCT FROM OLD.period_key
     OR NEW.reversal_of_id IS DISTINCT FROM OLD.reversal_of_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Apenas metadados do movimento podem ser alterados.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_transactions_immutable ON transactions;
DROP TRIGGER IF EXISTS trg_transactions_guard_mutation ON transactions;
CREATE TRIGGER trg_transactions_guard_mutation
  BEFORE UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION guard_transactions_mutation();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
    GRANT UPDATE (
      description, category_id, reference, customer_id, vehicle_id,
      appointment_id, service_category, job_title, payment_method,
      updated_at, updated_by
    ) ON transactions TO xflow_app;
  END IF;
END $$;
