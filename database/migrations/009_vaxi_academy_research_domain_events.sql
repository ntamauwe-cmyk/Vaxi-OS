-- Extend the approved append-only tenant event stream for Academy and research.
-- Payloads record lifecycle metadata only; learner work and generated content stay
-- in their existing storage and never enter the activity feed.
ALTER TABLE vaxi_domain_events
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_aggregate_type_check,
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_event_type_check,
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_aggregate_event_check,
  DROP CONSTRAINT IF EXISTS vaxi_domain_events_check;

ALTER TABLE vaxi_domain_events
  ADD CONSTRAINT vaxi_domain_events_aggregate_type_check
    CHECK (aggregate_type IN (
      'tenant','training_job','agent','marketplace_asset','knowledge_base','model_request','evaluation',
      'course','learning_path','course_project','research_run'
    )),
  ADD CONSTRAINT vaxi_domain_events_event_type_check
    CHECK (event_type IN (
      'tenant.created',
      'training_job.created','training_job.completed','training_job.cancelled',
      'agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed',
      'marketplace_asset.created','marketplace_asset.review_requested',
      'knowledge_base.created','knowledge_source.uploaded',
      'model_request.completed','model_request.failed',
      'evaluation.completed',
      'course.created','course.updated','course.published','course.archived','course.enrolled',
      'course.assessment_passed','course.assessment_failed','course.completed',
      'learning_path.created','learning_path.updated','learning_path.published','learning_path.archived','learning_path.enrolled',
      'course_project.submitted','course_project.reviewed',
      'research_run.started','research_run.completed','research_run.failed'
    )),
  ADD CONSTRAINT vaxi_domain_events_aggregate_event_check CHECK (
    (aggregate_type = 'tenant' AND event_type = 'tenant.created')
    OR (aggregate_type = 'training_job' AND event_type IN ('training_job.created','training_job.completed','training_job.cancelled'))
    OR (aggregate_type = 'agent' AND event_type IN ('agent.created','agent.activated','agent.deleted','agent.run_completed','agent.run_failed'))
    OR (aggregate_type = 'marketplace_asset' AND event_type IN ('marketplace_asset.created','marketplace_asset.review_requested'))
    OR (aggregate_type = 'knowledge_base' AND event_type IN ('knowledge_base.created','knowledge_source.uploaded'))
    OR (aggregate_type = 'model_request' AND event_type IN ('model_request.completed','model_request.failed'))
    OR (aggregate_type = 'evaluation' AND event_type = 'evaluation.completed')
    OR (aggregate_type = 'course' AND event_type IN ('course.created','course.updated','course.published','course.archived','course.enrolled','course.assessment_passed','course.assessment_failed','course.completed'))
    OR (aggregate_type = 'learning_path' AND event_type IN ('learning_path.created','learning_path.updated','learning_path.published','learning_path.archived','learning_path.enrolled'))
    OR (aggregate_type = 'course_project' AND event_type IN ('course_project.submitted','course_project.reviewed'))
    OR (aggregate_type = 'research_run' AND event_type IN ('research_run.started','research_run.completed','research_run.failed'))
  );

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
    WHEN 'course.created' THEN 'Academy course created'
    WHEN 'course.updated' THEN 'Academy course updated'
    WHEN 'course.published' THEN 'Academy course published'
    WHEN 'course.archived' THEN 'Academy course archived'
    WHEN 'course.enrolled' THEN 'Learner enrolled in a course'
    WHEN 'course.assessment_passed' THEN 'Learner passed an assessment'
    WHEN 'course.assessment_failed' THEN 'Learner attempted an assessment'
    WHEN 'course.completed' THEN 'Learner completed a course'
    WHEN 'learning_path.created' THEN 'Academy learning path created'
    WHEN 'learning_path.updated' THEN 'Academy learning path updated'
    WHEN 'learning_path.published' THEN 'Academy learning path published'
    WHEN 'learning_path.archived' THEN 'Academy learning path archived'
    WHEN 'learning_path.enrolled' THEN 'Learner enrolled in a learning path'
    WHEN 'course_project.submitted' THEN 'Academy project submitted'
    WHEN 'course_project.reviewed' THEN 'Academy project reviewed'
    WHEN 'research_run.started' THEN 'Research generation started'
    WHEN 'research_run.completed' THEN 'Research generation completed'
    WHEN 'research_run.failed' THEN 'Research generation failed'
    ELSE 'Workspace activity'
  END AS summary
FROM vaxi_domain_events;

COMMENT ON VIEW vaxi_workspace_activity_projection IS
  'Tenant-scoped CQRS activity projection over append-only VAXI domain events.';
