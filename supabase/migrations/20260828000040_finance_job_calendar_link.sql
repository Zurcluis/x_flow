-- Migration 000040: Ligar movimentos (transactions) a cliente, viatura, marcação do calendário, categoria de serviço e trabalho

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id),
  ADD COLUMN IF NOT EXISTS vehicle_id UUID REFERENCES vehicles(id),
  ADD COLUMN IF NOT EXISTS appointment_id UUID REFERENCES appointments(id),
  ADD COLUMN IF NOT EXISTS service_category VARCHAR(120),
  ADD COLUMN IF NOT EXISTS job_title VARCHAR(200);

CREATE INDEX IF NOT EXISTS idx_transactions_customer
  ON transactions (organization_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_vehicle
  ON transactions (organization_id, vehicle_id)
  WHERE vehicle_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_appointment
  ON transactions (organization_id, appointment_id)
  WHERE appointment_id IS NOT NULL;
