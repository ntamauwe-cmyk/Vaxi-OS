-- VAXI provider credentials live in Supabase Vault (replaces Azure Key Vault).
-- The API reads a secret by its tenant-scoped name through this function only.
-- Secrets are created by a workspace operator in Supabase Vault with the name
-- vaxi-<tenant id without dashes>-<provider>-<alias>.
CREATE EXTENSION IF NOT EXISTS supabase_vault;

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

REVOKE ALL ON FUNCTION public.vaxi_read_provider_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vaxi_read_provider_secret(text) TO service_role;
