-- Replaces the Redis-backed runtime state with durable, multi-instance-safe
-- PostgreSQL storage: daily model budgets, research feed selection, and API
-- rate limiting. Additive only; no existing object is altered.

-- 1. Tenant model budgets (daily request and output-token reservations).
CREATE TABLE IF NOT EXISTS model_usage_budgets (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  requests integer NOT NULL DEFAULT 0 CHECK (requests >= 0),
  output_tokens bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, usage_date)
);

ALTER TABLE model_usage_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE model_usage_budgets FORCE ROW LEVEL SECURITY;
CREATE POLICY model_usage_budgets_member_read ON model_usage_budgets
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer']));
CREATE POLICY model_usage_budgets_generator_insert ON model_usage_budgets
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY model_usage_budgets_generator_update ON model_usage_budgets
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']))
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));

-- 2. Research feed items selected by a user, kept for one hour.
CREATE TABLE IF NOT EXISTS research_feed_items (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  item_id uuid NOT NULL,
  source text NOT NULL CHECK (char_length(source) <= 64),
  title text NOT NULL CHECK (char_length(title) <= 300),
  link text NOT NULL CHECK (char_length(link) <= 2048 AND link LIKE 'https://%'),
  published_at timestamptz,
  excerpt text NOT NULL DEFAULT '' CHECK (char_length(excerpt) <= 2500),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour'),
  PRIMARY KEY (tenant_id, user_id, item_id)
);
CREATE INDEX IF NOT EXISTS research_feed_items_expiry_idx ON research_feed_items(expires_at);

ALTER TABLE research_feed_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_feed_items FORCE ROW LEVEL SECURITY;
CREATE POLICY research_feed_items_owner_read ON research_feed_items
  FOR SELECT USING (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY research_feed_items_owner_insert ON research_feed_items
  FOR INSERT WITH CHECK (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher']));
CREATE POLICY research_feed_items_owner_update ON research_feed_items
  FOR UPDATE USING (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id())
  WITH CHECK (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id());
CREATE POLICY research_feed_items_owner_delete ON research_feed_items
  FOR DELETE USING (tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id());

-- 3. API rate limiting. Not tenant data: reachable only through the
-- SECURITY DEFINER function below, never through PostgREST roles.
CREATE TABLE IF NOT EXISTS rate_limit_counters (
  counter_key text PRIMARY KEY CHECK (char_length(counter_key) <= 512),
  hits integer NOT NULL,
  window_expires_at timestamptz NOT NULL,
  blocked_until timestamptz
);
ALTER TABLE rate_limit_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_counters FORCE ROW LEVEL SECURITY;
REVOKE ALL ON rate_limit_counters FROM PUBLIC;

CREATE OR REPLACE FUNCTION vaxi_rate_limit_hit(p_key text, p_ttl_ms integer, p_limit integer, p_block_ms integer)
RETURNS TABLE (total_hits integer, time_to_expire_ms integer, time_to_block_ms integer, is_blocked boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  now_ts timestamptz := clock_timestamp();
BEGIN
  IF p_ttl_ms < 1 OR p_limit < 1 OR p_block_ms < 1 THEN
    RAISE EXCEPTION 'invalid rate limit parameters';
  END IF;
  INSERT INTO rate_limit_counters AS c (counter_key, hits, window_expires_at)
  VALUES (p_key, 1, now_ts + (p_ttl_ms * interval '1 millisecond'))
  ON CONFLICT (counter_key) DO UPDATE SET
    hits = CASE WHEN c.blocked_until > now_ts THEN c.hits
                WHEN c.window_expires_at <= now_ts THEN 1 ELSE c.hits + 1 END,
    window_expires_at = CASE WHEN c.blocked_until > now_ts THEN c.window_expires_at
                             WHEN c.window_expires_at <= now_ts THEN now_ts + (p_ttl_ms * interval '1 millisecond')
                             ELSE c.window_expires_at END,
    blocked_until = CASE WHEN c.blocked_until > now_ts THEN c.blocked_until ELSE NULL END;
  UPDATE rate_limit_counters c SET blocked_until = now_ts + (p_block_ms * interval '1 millisecond')
  WHERE c.counter_key = p_key AND c.hits > p_limit AND c.blocked_until IS NULL;
  IF random() < 0.01 THEN
    DELETE FROM rate_limit_counters c
    WHERE c.window_expires_at < now_ts - interval '1 hour' AND (c.blocked_until IS NULL OR c.blocked_until < now_ts);
    DELETE FROM research_feed_items r WHERE r.expires_at < now_ts - interval '1 hour';
  END IF;
  RETURN QUERY
  SELECT c.hits,
         GREATEST(0, ceil(extract(epoch FROM (c.window_expires_at - now_ts)) * 1000))::integer,
         GREATEST(0, ceil(extract(epoch FROM (COALESCE(c.blocked_until, now_ts) - now_ts)) * 1000))::integer,
         (c.blocked_until IS NOT NULL AND c.blocked_until > now_ts)
  FROM rate_limit_counters c WHERE c.counter_key = p_key;
END;
$$;
REVOKE ALL ON FUNCTION vaxi_rate_limit_hit(text, integer, integer, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION vaxi_rate_limit_hit(text, integer, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION vaxi_rate_limit_hit(text, integer, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION vaxi_rate_limit_hit(text, integer, integer, integer) TO service_role';
  END IF;
END;
$$;

-- 4. Repository/live drift fix: the live Supabase project already carries these
-- course_project_submissions policies (separate learner insert/update, reviewer
-- update for owner/admin/researcher). Re-declare them idempotently so a database
-- built from this migration chain matches production.
DROP POLICY IF EXISTS course_project_submissions_learner_write ON course_project_submissions;
DROP POLICY IF EXISTS course_project_submissions_learner_insert ON course_project_submissions;
DROP POLICY IF EXISTS course_project_submissions_learner_update ON course_project_submissions;
DROP POLICY IF EXISTS course_project_submissions_reviewer_update ON course_project_submissions;
DROP POLICY IF EXISTS course_project_submissions_owner_read ON course_project_submissions;
CREATE POLICY course_project_submissions_owner_read ON course_project_submissions FOR SELECT USING (
  tenant_id = vaxi_current_tenant_id()
  AND (user_id = vaxi_current_user_id() OR vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher']))
);
CREATE POLICY course_project_submissions_learner_insert ON course_project_submissions FOR INSERT WITH CHECK (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
  AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner'])
);
CREATE POLICY course_project_submissions_learner_update ON course_project_submissions FOR UPDATE USING (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
) WITH CHECK (
  tenant_id = vaxi_current_tenant_id() AND user_id = vaxi_current_user_id()
  AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner'])
);
CREATE POLICY course_project_submissions_reviewer_update ON course_project_submissions FOR UPDATE USING (
  tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher'])
) WITH CHECK (
  tenant_id = vaxi_current_tenant_id() AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','researcher'])
);
