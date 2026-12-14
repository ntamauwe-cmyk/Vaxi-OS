-- Supabase-specific hardening for the approved VAXI database functions.
-- Public certificate verification is served by the VAXI API; direct PostgREST
-- RPC execution is limited to the server-side service role.
ALTER FUNCTION public.vaxi_current_tenant_id() SET search_path = pg_catalog, public;
ALTER FUNCTION public.vaxi_current_user_id() SET search_path = pg_catalog, public;
ALTER FUNCTION public.vaxi_current_oidc_issuer() SET search_path = pg_catalog, public;
ALTER FUNCTION public.vaxi_current_oidc_subject() SET search_path = pg_catalog, public;
ALTER FUNCTION public.vaxi_has_tenant_role(uuid, text[]) SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.vaxi_verify_academy_certificate(text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.vaxi_verify_academy_certificate(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.vaxi_verify_academy_certificate(text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.vaxi_verify_academy_certificate(text) TO service_role';
  END IF;
END;
$$;
