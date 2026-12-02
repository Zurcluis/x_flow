-- Migration 000039: Suporte a transferências entre contas e conta associada em rubricas recorrentes

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS transfer_to_account_id UUID REFERENCES bank_accounts(id);

ALTER TABLE recurring_rules
  ADD COLUMN IF NOT EXISTS bank_account_id UUID REFERENCES bank_accounts(id);

CREATE INDEX IF NOT EXISTS idx_transactions_transfer_to
  ON transactions (transfer_to_account_id)
  WHERE transfer_to_account_id IS NOT NULL;
