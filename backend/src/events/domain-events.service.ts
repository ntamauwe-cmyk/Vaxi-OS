import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

export type DomainEventInput = {
  tenantId: string;
  actorId: string;
  aggregateType: 'tenant' | 'training_job' | 'agent' | 'marketplace_asset' | 'knowledge_base' | 'model_request' | 'evaluation'
    | 'course' | 'learning_path' | 'course_project' | 'research_run';
  aggregateId: string;
  eventType:
    | 'tenant.created'
    | 'training_job.created'
    | 'training_job.completed'
    | 'training_job.cancelled'
    | 'agent.created'
    | 'agent.activated'
    | 'agent.deleted'
    | 'agent.run_completed'
    | 'agent.run_failed'
    | 'marketplace_asset.created'
    | 'marketplace_asset.review_requested'
    | 'knowledge_base.created'
    | 'knowledge_source.uploaded'
    | 'model_request.completed'
    | 'model_request.failed'
    | 'evaluation.completed'
    | 'course.created' | 'course.updated' | 'course.published' | 'course.archived' | 'course.enrolled'
    | 'course.assessment_passed' | 'course.assessment_failed' | 'course.completed'
    | 'learning_path.created' | 'learning_path.updated' | 'learning_path.published' | 'learning_path.archived' | 'learning_path.enrolled'
    | 'course_project.submitted' | 'course_project.reviewed'
    | 'research_run.started' | 'research_run.completed' | 'research_run.failed';
  payload: Readonly<Record<string, string | number | boolean | null>>;
};

@Injectable()
export class DomainEventsService {
  async append(client: PoolClient, event: DomainEventInput) {
    const streamKey = `${event.tenantId}:${event.aggregateType}:${event.aggregateId}`;
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [streamKey]);

    const version = await client.query<{ nextVersion: string }>(
      `SELECT (COALESCE(MAX(stream_version), 0) + 1)::text AS "nextVersion"
       FROM vaxi_domain_events
       WHERE tenant_id = $1 AND aggregate_type = $2 AND aggregate_id = $3`,
      [event.tenantId, event.aggregateType, event.aggregateId],
    );
    const streamVersion = version.rows[0]?.nextVersion;
    if (!streamVersion) throw new Error('Could not allocate a domain event stream version.');

    const inserted = await client.query<{ eventId: string; streamVersion: string }>(
      `INSERT INTO vaxi_domain_events
         (tenant_id, actor_id, aggregate_type, aggregate_id, stream_version, event_type, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING event_id AS "eventId", stream_version::text AS "streamVersion"`,
      [event.tenantId, event.actorId, event.aggregateType, event.aggregateId, streamVersion,
       event.eventType, JSON.stringify(event.payload)],
    );
    const persisted = inserted.rows[0];
    if (!persisted) throw new Error('The domain event was not persisted.');

    // The migration trigger sends the commit-delayed wake-up notification.
    return persisted;
  }

  async list(client: PoolClient, tenantId: string, cursor: string | undefined, limit: number) {
    const boundedLimit = Math.max(1, Math.min(100, Math.trunc(limit || 50)));
    let before: { occurredAt: Date; eventId: string } | undefined;
    if (cursor) {
      const cursorResult = await client.query<{ occurredAt: Date; eventId: string }>(
        `SELECT occurred_at AS "occurredAt", event_id AS "eventId"
         FROM vaxi_domain_events WHERE event_id = $1 AND tenant_id = $2`, [cursor, tenantId],
      );
      before = cursorResult.rows[0];
      if (!before) return { items: [], nextCursor: null };
    }

    const page = before
      ? await client.query(
        `SELECT event_id AS "eventId", aggregate_type AS "aggregateType",
                aggregate_id AS "aggregateId", stream_version AS "streamVersion",
                event_type AS "eventType", payload, occurred_at AS "occurredAt"
         FROM vaxi_domain_events
         WHERE tenant_id = $1 AND (occurred_at, event_id) < ($2, $3)
         ORDER BY occurred_at DESC, event_id DESC LIMIT $4`,
        [tenantId, before.occurredAt, before.eventId, boundedLimit + 1],
      )
      : await client.query(
        `SELECT event_id AS "eventId", aggregate_type AS "aggregateType",
                aggregate_id AS "aggregateId", stream_version AS "streamVersion",
                event_type AS "eventType", payload, occurred_at AS "occurredAt"
         FROM vaxi_domain_events WHERE tenant_id = $1
         ORDER BY occurred_at DESC, event_id DESC LIMIT $2`,
        [tenantId, boundedLimit + 1],
      );
    const hasMore = page.rows.length > boundedLimit;
    const items = page.rows.slice(0, boundedLimit);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.eventId ?? null : null };
  }

  async listActivity(client: PoolClient, tenantId: string, cursor: string | undefined, limit: number) {
    const boundedLimit = Math.max(1, Math.min(100, Math.trunc(limit || 50)));
    let before: { occurredAt: Date; eventId: string } | undefined;
    if (cursor) {
      const cursorResult = await client.query<{ occurredAt: Date; eventId: string }>(
        `SELECT occurred_at AS "occurredAt", event_id AS "eventId"
         FROM vaxi_workspace_activity_projection WHERE event_id = $1 AND tenant_id = $2`,
        [cursor, tenantId],
      );
      before = cursorResult.rows[0];
      if (!before) return { items: [], nextCursor: null };
    }

    const page = await client.query(
      `SELECT event_id AS "eventId", aggregate_type AS "aggregateType",
              aggregate_id AS "aggregateId", stream_version AS "streamVersion",
              event_type AS "eventType", summary, occurred_at AS "occurredAt"
       FROM vaxi_workspace_activity_projection
       WHERE tenant_id = $1
         AND ($2::timestamptz IS NULL OR (occurred_at, event_id) < ($2, $3::uuid))
       ORDER BY occurred_at DESC, event_id DESC LIMIT $4`,
      [tenantId, before?.occurredAt ?? null, before?.eventId ?? null, boundedLimit + 1],
    );
    const hasMore = page.rows.length > boundedLimit;
    const items = page.rows.slice(0, boundedLimit);
    return { items, nextCursor: hasMore ? items[items.length - 1]?.eventId ?? null : null };
  }
}
