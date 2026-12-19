-- Knowledge source file contents live in PostgreSQL (Supabase) instead of Azure Blob.
-- Sources are limited to 64 KiB of UTF-8 text, so rows are small. Contents share the
-- tenant RLS boundary of the source record and are removed with it.
CREATE TABLE IF NOT EXISTS knowledge_source_objects (
  tenant_id uuid NOT NULL,
  blob_key text NOT NULL,
  content_type text NOT NULL,
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 65536),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, blob_key),
  FOREIGN KEY (tenant_id, blob_key) REFERENCES knowledge_sources(tenant_id, blob_key) ON DELETE CASCADE
);

ALTER TABLE knowledge_source_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_source_objects FORCE ROW LEVEL SECURITY;

CREATE POLICY knowledge_source_objects_author_read ON knowledge_source_objects
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
CREATE POLICY knowledge_source_objects_author_insert ON knowledge_source_objects
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
CREATE POLICY knowledge_source_objects_author_delete ON knowledge_source_objects
  FOR DELETE USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
