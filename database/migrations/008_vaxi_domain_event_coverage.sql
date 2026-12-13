-- Extend the append-only event model to additional approved bounded contexts.
ALTER TABLE vaxi_domain_events
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_aggregate_type_check,
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_event_type_check,
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_check;

ALTER TABLE vaxi_domain_events
  ADD CONSTRAINT vaxi_domain_events_aggregate_type_check
    CHECK (aggregate_type IN (
      'tenant','training_job','agent','marketplace_asset','knowledge_base','model_request','evaluation'
    )),
  ADD CONSTRAINT vaxi_domain_events_event_type_check
    CHECK (event_type IN (
      'tenant.created',
      'training_job.created','training_job.completed','training_job.cancelled',
      'agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed',
      'marketplace_asset.created','marketplace_asset.review_requested',
      'knowledge_base.created','knowledge_source.uploaded',
      'model_request.completed','model_request.failed',
      'evaluation.completed'
    )),
  ADD CONSTRAINT vaxi_domain_events_aggregate_event_check CHECK (
    (aggregate_type = 'tenant' AND event_type = 'tenant.created')
    OR (aggregate_type = 'training_job' AND event_type IN ('training_job.created','training_job.completed','training_job.cancelled'))
    OR (aggregate_type = 'agent' AND event_type IN ('agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed'))
    OR (aggregate_type = 'marketplace_asset' AND event_type IN ('marketplace_asset.created','marketplace_asset.review_requested'))
    OR (aggregate_type = 'knowledge_base' AND event_type IN ('knowledge_base.created','knowledge_source.uploaded'))
    OR (aggregate_type = 'model_request' AND event_type IN ('model_request.completed','model_request.failed'))
    OR (aggregate_type = 'evaluation' AND event_type = 'evaluation.completed')
  );
