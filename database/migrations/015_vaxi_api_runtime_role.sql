-- Runtime role for the VAXI API. The API signs in with a privileged owner role that bypasses
-- row-level security (on Supabase, `postgres`). Setting VAXI_API_DB_ROLE=vaxi_api makes every
-- request transaction run `SET LOCAL ROLE vaxi_api`, so the tenant RLS policies are enforced.
-- vaxi_api cannot bypass RLS, cannot log in, owns nothing, and cannot read provider secrets
-- or the rate-limit table (those are reached only through restricted SECURITY DEFINER functions).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vaxi_api') THEN
    CREATE ROLE vaxi_api NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
  EXECUTE format('GRANT vaxi_api TO %I', current_user);
END $$;

GRANT USAGE ON SCHEMA public TO vaxi_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vaxi_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vaxi_api;

-- Append-only and internal tables.
REVOKE UPDATE, DELETE ON audit_events, vaxi_domain_events FROM vaxi_api;
REVOKE ALL ON rate_limit_counters FROM vaxi_api;

-- Policy helper functions and the public certificate check.
GRANT EXECUTE ON FUNCTION vaxi_current_tenant_id(), vaxi_current_user_id(), vaxi_current_oidc_issuer(),
  vaxi_current_oidc_subject(), vaxi_has_tenant_role(uuid, text[]), vaxi_verify_academy_certificate(text) TO vaxi_api;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA extensions TO vaxi_api';
  END IF;
END $$;

-- Tables added by later migrations are reachable by the runtime role too (RLS still applies).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO vaxi_api;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO vaxi_api;
