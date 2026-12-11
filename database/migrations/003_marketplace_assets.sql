-- Tenant-owned marketplace submissions. Public listings and transactions are
-- deliberately unavailable until platform moderation and billing are deployed.
CREATE TABLE IF NOT EXISTS marketplace_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES app_users(id),
  asset_type text NOT NULL CHECK (asset_type IN ('agent','prompt_pack','course','template','workflow','dataset','automation')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 4_000),
  license text NOT NULL DEFAULT 'all_rights_reserved' CHECK (license IN ('all_rights_reserved','cc_by_4','cc_by_sa_4','mit')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_review','published','suspended','archived')),
  review_status text NOT NULL DEFAULT 'not_submitted' CHECK (review_status IN ('not_submitted','pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS marketplace_assets_tenant_idx ON marketplace_assets(tenant_id, created_at DESC);

ALTER TABLE marketplace_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_assets FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_assets_member_read ON marketplace_assets
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer','business'])
  );
CREATE POLICY marketplace_assets_author_insert ON marketplace_assets
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND created_by = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','business'])
  );
CREATE POLICY marketplace_assets_author_update ON marketplace_assets
  FOR UPDATE USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','business'])
  ) WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','business'])
  );
CREATE POLICY marketplace_assets_author_delete ON marketplace_assets
  FOR DELETE USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin'])
  );
