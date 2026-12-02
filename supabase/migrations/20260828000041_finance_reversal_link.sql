-- Migration 000041: Ligar estornos ao movimento original e impedir estorno duplicado

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS reversal_of_id UUID REFERENCES transactions(id);

CREATE INDEX IF NOT EXISTS idx_transactions_reversal_of
  ON transactions (reversal_of_id)
  WHERE reversal_of_id IS NOT NULL;
