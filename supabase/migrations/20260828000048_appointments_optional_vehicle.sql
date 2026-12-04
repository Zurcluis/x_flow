-- Permitir marcações sem viatura e sem baia associada (ex.: Decoração de Interiores, Comunicação Visual fora das instalações)
ALTER TABLE appointments
  ALTER COLUMN vehicle_id DROP NOT NULL,
  ALTER COLUMN bay_id DROP NOT NULL;
