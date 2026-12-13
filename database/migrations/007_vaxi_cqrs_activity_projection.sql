-- CQRS read side for workspace activity. The append-only event stream remains
-- authoritative; this view exposes the stable activity contract to queries.
CREATE OR REPLACE VIEW vaxi_workspace_activity_projection
WITH (security_invoker = true)
AS
SELECT
  event_id,
  tenant_id,
  aggregate_type,
  aggregate_id,
  stream_version,
  event_type,
  occurred_at,
  CASE event_type
    WHEN 'tenant.created' THEN 'Workspace created'
    WHEN 'training_job.created' THEN 'Training job configured'
    WHEN 'training_job.completed' THEN 'Training job completed'
    WHEN 'training_job.cancelled' THEN 'Training job cancelled'
    WHEN 'agent.created' THEN 'Agent created'
    WHEN 'agent.activated' THEN 'Agent activated'
    WHEN 'agent.deleted' THEN 'Agent removed'
    WHEN 'agent.run_completed' THEN 'Agent run completed'
    WHEN 'agent.run_failed' THEN 'Agent run failed'
    WHEN 'marketplace_asset.created' THEN 'Marketplace draft created'
    WHEN 'marketplace_asset.review_requested' THEN 'Asset submitted for review'
    WHEN 'knowledge_base.created' THEN 'Knowledge base created'
    WHEN 'knowledge_source.uploaded' THEN 'Knowledge source added'
    WHEN 'model_request.completed' THEN 'Model request completed'
    WHEN 'model_request.failed' THEN 'Model request failed'
    WHEN 'evaluation.completed' THEN 'Model evaluation completed'
    ELSE 'Workspace activity'
  END AS summary
FROM vaxi_domain_events;

COMMENT ON VIEW vaxi_workspace_activity_projection IS
  'Tenant-scoped CQRS read model over the append-only VAXI domain event stream.';

-- Notifications are transactionally coupled to the durable event row. Consumers
-- treat NOTIFY as a wake-up signal and resume from the durable event cursor.
CREATE OR REPLACE FUNCTION vaxi_notify_domain_event() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM pg_notify('vaxi_domain_events', NEW.event_id::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vaxi_domain_event_notify ON vaxi_domain_events;
CREATE TRIGGER vaxi_domain_event_notify
AFTER INSERT ON vaxi_domain_events
FOR EACH ROW EXECUTE FUNCTION vaxi_notify_domain_event();
