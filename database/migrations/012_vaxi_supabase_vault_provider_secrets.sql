-- VAXI provider credentials live in Supabase Vault (replaces Azure Key Vault).
-- The API reads a secret by its tenant-scoped name through this function only.
-- Secrets are created by a workspace operator in Supabase Vault with the name
-- vaxi-<tenant id without dashes>-<provider>-<alias>.
-- Supabase provides the extension; plain PostgreSQL (CI, local) skips it, and the
-- function below only resolves vault.decrypted_secrets when it is called.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'supabase_vault') THEN
    CREATE EXTENSION IF NOT EXISTS supabase_vault;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vaxi_read_provider_secret(p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_value text;
BEGIN
  IF p_name IS NULL OR p_name !~ '^vaxi-[0-9a-f]{32}-[a-z0-9_-]+-[a-z0-9_-]+$' THEN
    RAISE EXCEPTION 'invalid provider secret name' USING ERRCODE = '22023';
  END IF;
  SELECT decrypted_secret INTO v_value FROM vault.decrypted_secrets WHERE name = p_name LIMIT 1;
  RETURN v_value;
END;
$$;

REVOKE ALL ON FUNCTION public.vaxi_read_provider_secret(text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.vaxi_read_provider_secret(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.vaxi_read_provider_secret(text) FROM authenticated';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.vaxi_read_provider_secret(text) TO service_role';
  END IF;
END $$;
