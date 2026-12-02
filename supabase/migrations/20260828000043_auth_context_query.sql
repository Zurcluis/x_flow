-- Migration 000043: contexto de autenticação numa única consulta (performance)
-- Substitui as 2 transações (~9 round-trips) de resolução de sessão + perfil por
-- uma função SECURITY DEFINER que devolve o contexto da sessão de uma só vez.

CREATE OR REPLACE FUNCTION public.auth_context_from_token(p_token_hash text)
RETURNS TABLE (
  profile_id uuid,
  organization_id uuid,
  name text,
  email text,
  role text,
  must_change_password boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, s.organization_id, p.name, p.email, m.role::text, p.must_change_password
  FROM auth_sessions s
  JOIN profiles p ON p.id = s.profile_id
  JOIN organization_memberships m
    ON m.profile_id = p.id
   AND m.organization_id = s.organization_id
   AND m.status = 'active'
  WHERE s.token_hash = p_token_hash
    AND s.revoked_at IS NULL
    AND s.expires_at > NOW()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_context_from_token(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'xflow_app') THEN
    GRANT EXECUTE ON FUNCTION public.auth_context_from_token(text) TO xflow_app;
  END IF;
END $$;
