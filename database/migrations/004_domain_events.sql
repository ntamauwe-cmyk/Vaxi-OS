-- Append-only tenant domain events for the approved event-driven architecture.
-- Each event is written in the same PostgreSQL transaction as its aggregate change.
CREATE TABLE IF NOT EXISTS vaxi_domain_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  aggregate_type text NOT NULL CHECK (aggregate_type IN ('tenant','training_job','agent','marketplace_asset')),
  aggregate_id uuid NOT NULL,
  stream_version bigint NOT NULL CHECK (stream_version > 0),
  event_type text NOT NULL CHECK (event_type IN (
    'tenant.created','training_job.created','training_job.completed','training_job.cancelled',
    'agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed',
    'marketplace_asset.created','marketplace_asset.review_requested'
  )),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, aggregate_type, aggregate_id, stream_version),
  CHECK (
    (aggregate_type = 'tenant' AND event_type = 'tenant.created')
    OR (aggregate_type = 'training_job' AND event_type IN ('training_job.created','training_job.completed','training_job.cancelled'))
    OR (aggregate_type = 'agent' AND event_type IN ('agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed'))
    OR (aggregate_type = 'marketplace_asset' AND event_type IN ('marketplace_asset.created','marketplace_asset.review_requested'))
  ),
  CHECK (octet_length(payload::text) <= 8192)
);
CREATE INDEX IF NOT EXISTS vaxi_domain_events_tenant_time_idx
  ON vaxi_domain_events(tenant_id, occurred_at DESC);
ALTER TABLE vaxi_domain_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE vaxi_domain_events FORCE ROW LEVEL SECURITY;
CREATE POLICY vaxi_domain_events_member_read ON vaxi_domain_events
  FOR SELECT USING (
    tenant_id = vaxi_current_tenant_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
CREATE POLICY vaxi_domain_events_member_insert ON vaxi_domain_events
  FOR INSERT WITH CHECK (
    tenant_id = vaxi_current_tenant_id()
    AND actor_id = vaxi_current_user_id()
    AND vaxi_has_tenant_role(tenant_id, ARRAY['owner','admin','developer','researcher','learner','viewer'])
  );
