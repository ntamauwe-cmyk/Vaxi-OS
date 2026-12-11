-- VAXI OS incremental knowledge ingestion and Qdrant reference metadata.
-- Existing 001 records remain immutable; all content continues to be tenant scoped.

CREATE UNIQUE INDEX IF NOT EXISTS knowledge_sources_tenant_kb_id_uq
  ON knowledge_sources (tenant_id, knowledge_base_id, id);

ALTER TABLE knowledge_sources
  ADD COLUMN IF NOT EXISTS scan_result text CHECK (scan_result IN ('clean','infected')),
  ADD COLUMN IF NOT EXISTS scan_engine text,
  ADD COLUMN IF NOT EXISTS scan_signature_version text,
  ADD COLUMN IF NOT EXISTS scanned_at timestamptz,
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS failure_code text CHECK (failure_code IS NULL OR failure_code IN ('scanner_unavailable','embedding_unavailable','index_unavailable','content_invalid','checksum_mismatch'));

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL,
  source_id uuid NOT NULL,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 8_000),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  vector_point_id uuid NOT NULL UNIQUE,
  indexed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, source_id, chunk_index),
  FOREIGN KEY (tenant_id, knowledge_base_id) REFERENCES knowledge_bases(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, knowledge_base_id, source_id)
    REFERENCES knowledge_sources(tenant_id, knowledge_base_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS knowledge_chunks_source_idx ON knowledge_chunks(tenant_id, source_id, chunk_index);
CREATE INDEX IF NOT EXISTS knowledge_chunks_kb_idx ON knowledge_chunks(tenant_id, knowledge_base_id, indexed_at);

ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks FORCE ROW LEVEL SECURITY;
CREATE POLICY knowledge_chunks_member_read ON knowledge_chunks
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
CREATE POLICY knowledge_chunks_author_insert ON knowledge_chunks
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
CREATE POLICY knowledge_chunks_author_update ON knowledge_chunks
  FOR UPDATE USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  ) WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
CREATE POLICY knowledge_chunks_author_delete ON knowledge_chunks
  FOR DELETE USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher'])
  );
