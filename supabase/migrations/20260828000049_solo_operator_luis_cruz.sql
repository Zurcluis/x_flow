-- Atualiza a equipa inicial para refletir que Luís Cruz é o único colaborador ativo na X-Motion
UPDATE profiles
SET name = 'Luís Cruz',
    updated_at = NOW()
WHERE lower(email) = 'luis@xmotion.pt';

UPDATE employees
SET name = 'Luís Cruz'
WHERE lower(email) = 'luis@xmotion.pt';

-- Reatribuir baias e marcações existentes para Luís Cruz
UPDATE bays
SET default_technician_id = (
  SELECT id FROM profiles WHERE lower(email) = 'luis@xmotion.pt' LIMIT 1
)
WHERE EXISTS (SELECT 1 FROM profiles WHERE lower(email) = 'luis@xmotion.pt');

UPDATE appointments
SET technician_id = (
  SELECT id FROM profiles WHERE lower(email) = 'luis@xmotion.pt' LIMIT 1
)
WHERE technician_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM profiles WHERE lower(email) = 'luis@xmotion.pt');

-- Suspender acessos dos perfis demo antigos (mantendo integridade referencial de registos históricos)
UPDATE organization_memberships
SET status = 'suspended',
    updated_at = NOW()
WHERE profile_id IN (
  SELECT id FROM profiles
  WHERE lower(email) IN ('joao@xmotion.pt', 'ricardo@xmotion.pt', 'miguel@xmotion.pt', 'patricia@xmotion.pt')
);

-- Remover colaboradores demo da tabela employees, mantendo apenas Luís Cruz
DELETE FROM employees
WHERE lower(email) IN (
  'joao@xmotion.pt',
  'ricardo@xmotion.pt',
  'miguel@xmotion.pt',
  'patricia@xmotion.pt',
  'tiago@xmotion.pt'
);
