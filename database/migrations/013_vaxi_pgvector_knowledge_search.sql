-- Knowledge vector search on PostgreSQL (pgvector) instead of Qdrant.
-- Embeddings live beside their chunk, so the existing knowledge_chunks tenant RLS
-- policies already protect them. Dimension is not fixed so the embedding model can
-- change; search is exact (cosine) and always filtered by tenant and knowledge base.
-- Supabase provides pgvector; plain PostgreSQL (CI, local) skips this migration.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
      CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
    ELSE
      CREATE EXTENSION IF NOT EXISTS vector;
    END IF;
    EXECUTE format('ALTER TABLE public.knowledge_chunks ADD COLUMN IF NOT EXISTS embedding %s',
      (SELECT format('%I.vector', n.nspname) FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'vector'));
  END IF;
END $$;
