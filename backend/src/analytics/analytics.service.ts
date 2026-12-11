import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';

const analyticsRoles = new Set(['owner', 'admin', 'developer', 'researcher', 'business']);

@Injectable()
export class AnalyticsService {
  constructor(private readonly database: TenantDatabaseService) {}

  async usage(principal: VaxiPrincipal) {
    const tenantId = principal.tenantId;
    if (!tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    if (!analyticsRoles.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot view analytics.');
    return this.database.withTenant(principal, tenantId, async (client) => {
      const [totals, providers, daily, membership, learning, agentPerformance] = await Promise.all([
        client.query(
          `SELECT
             count(*) FILTER (WHERE action = 'model.generation.completed')::int AS "modelRequests",
             count(*) FILTER (WHERE action = 'model.generation.failed')::int AS "modelFailures",
             count(*) FILTER (WHERE action = 'agent.run_completed')::int AS "agentRuns",
             count(*) FILTER (WHERE action = 'agent.run_failed')::int AS "agentFailures",
             count(*) FILTER (WHERE action = 'evaluation.judges_completed')::int AS "evaluations",
             count(*) FILTER (WHERE action = 'learning.assessment_submitted')::int AS "learningAssessments",
             count(*) FILTER (WHERE action = 'learning.course_enrolled')::int AS "courseEnrollments",
             count(*) FILTER (WHERE action = 'learning.path_enrolled')::int AS "learningPathEnrollments",
             count(*) FILTER (WHERE action = 'learning.project_submitted')::int AS "learningProjectSubmissions",
             count(*) FILTER (WHERE action LIKE 'training_job.%')::int AS "trainingEvents",
             count(*) FILTER (WHERE action = 'evaluation.judges_completed'
               AND details->>'reviewRequired' = 'true')::int AS "humanReviewFlags",
             coalesce(sum(CASE WHEN action = 'model.generation.completed'
               AND details->>'inputTokens' ~ '^[0-9]+$' THEN (details->>'inputTokens')::bigint ELSE 0 END),0)::bigint AS "inputTokens",
             coalesce(sum(CASE WHEN action = 'model.generation.completed'
               AND details->>'outputTokens' ~ '^[0-9]+$' THEN (details->>'outputTokens')::bigint ELSE 0 END),0)::bigint AS "outputTokens",
             round(avg(CASE WHEN action = 'model.generation.completed'
               AND details->>'durationMs' ~ '^[0-9]+(\\.[0-9]+)?$' THEN (details->>'durationMs')::numeric END),1) AS "averageModelLatencyMs",
             round(avg(CASE WHEN action = 'evaluation.judges_completed'
               AND details->'consensus'->>'accuracy' ~ '^[0-9]+$' THEN (details->'consensus'->>'accuracy')::numeric END),1) AS "averageJudgeAccuracy"
             ,round(avg(CASE WHEN action = 'evaluation.judges_completed'
               AND details->'consensus'->>'safety_score' ~ '^[0-9]+$' THEN (details->'consensus'->>'safety_score')::numeric END),1) AS "averageJudgeSafety"
             ,round(avg(CASE WHEN action = 'evaluation.judges_completed'
               AND details->'consensus'->>'hallucination_risk' ~ '^[0-9]+$' THEN (details->'consensus'->>'hallucination_risk')::numeric END),1) AS "averageJudgeHallucinationRisk"
             ,count(*) FILTER (WHERE action = 'evaluation.judges_completed'
               AND details->'consensus'->>'hallucination_risk' ~ '^[0-9]+$'
               AND (details->'consensus'->>'hallucination_risk')::int > 25)::int AS "highJudgeRiskEvaluations"
           FROM audit_events WHERE tenant_id = $1 AND occurred_at >= now() - interval '30 days'`, [tenantId],
        ),
        client.query(
          `SELECT details->>'provider' AS provider,
                  count(*) FILTER (WHERE action = 'model.generation.completed')::int AS requests,
                  count(*) FILTER (WHERE action = 'model.generation.failed')::int AS failures,
                  coalesce(sum(CASE WHEN details->>'outputTokens' ~ '^[0-9]+$' THEN (details->>'outputTokens')::bigint ELSE 0 END),0)::bigint AS "outputTokens",
                  round(avg(CASE WHEN action = 'model.generation.completed' AND details->>'durationMs' ~ '^[0-9]+(\\.[0-9]+)?$' THEN (details->>'durationMs')::numeric END),1) AS "averageLatencyMs"
           FROM audit_events WHERE tenant_id = $1 AND action IN ('model.generation.completed','model.generation.failed')
             AND occurred_at >= now() - interval '30 days'
           GROUP BY details->>'provider' ORDER BY requests DESC LIMIT 20`, [tenantId],
        ),
        client.query(
          `SELECT to_char(date_trunc('day', occurred_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
                  count(*) FILTER (WHERE action = 'model.generation.completed')::int AS "modelRequests",
                  count(*) FILTER (WHERE action = 'model.generation.failed')::int AS "modelFailures",
                  count(*) FILTER (WHERE action = 'agent.run_completed')::int AS "agentRuns",
                  count(*) FILTER (WHERE action = 'agent.run_failed')::int AS "agentFailures",
                  count(*) FILTER (WHERE action = 'evaluation.judges_completed')::int AS evaluations
           FROM audit_events WHERE tenant_id = $1 AND occurred_at >= now() - interval '30 days'
           GROUP BY date_trunc('day', occurred_at AT TIME ZONE 'UTC') ORDER BY date`, [tenantId],
        ),
        client.query(
          `SELECT count(*) FILTER (WHERE status = 'active')::int AS "activeMembers",
                  count(*) FILTER (WHERE status = 'active' AND created_at >= now() - interval '30 days')::int AS "newMembers30d",
                  (SELECT count(DISTINCT actor_id)::int FROM audit_events
                   WHERE tenant_id = $1 AND actor_id IS NOT NULL AND occurred_at >= now() - interval '30 days') AS "activeMembers30d"
           FROM tenant_memberships WHERE tenant_id = $1`, [tenantId],
        ),
        client.query(
          `SELECT count(*)::int AS enrollments,
                  count(*) FILTER (WHERE status = 'completed')::int AS completions,
                  round(avg(progress_percent),1) AS "averageProgressPercent",
                  count(DISTINCT user_id)::int AS learners
           FROM learning_enrollments WHERE tenant_id = $1`, [tenantId],
        ),
        client.query(
          `SELECT count(*) FILTER (WHERE action = 'agent.run_completed')::int AS successes,
                  count(*) FILTER (WHERE action = 'agent.run_failed')::int AS failures,
                  round(avg(CASE WHEN action = 'agent.run_completed' AND details->>'durationMs' ~ '^[0-9]+(\\.[0-9]+)?$'
                    THEN (details->>'durationMs')::numeric END),1) AS "averageDurationMs"
           FROM audit_events WHERE tenant_id = $1
             AND action IN ('agent.run_completed','agent.run_failed')
             AND occurred_at >= now() - interval '30 days'`, [tenantId],
        ),
      ]);
      const totalsRow = totals.rows[0];
      const providerRows = providers.rows.map((provider) => {
        const requests = Number(provider.requests ?? 0);
        const failures = Number(provider.failures ?? 0);
        return { ...provider, failureRatePercent: requests + failures ? Math.round((failures / (requests + failures)) * 10_000) / 100 : null };
      });
      const memberRow = membership.rows[0];
      const activeMembers = Number(memberRow.activeMembers ?? 0);
      const activeMembers30d = Number(memberRow.activeMembers30d ?? 0);
      const agentRow = agentPerformance.rows[0];
      const agentRuns = Number(agentRow.successes ?? 0);
      const agentFailures = Number(agentRow.failures ?? 0);
      return {
        windowDays: 30,
        ...totalsRow,
        modelFailureRatePercent: Number(totalsRow.modelRequests ?? 0) + Number(totalsRow.modelFailures ?? 0)
          ? Math.round((Number(totalsRow.modelFailures ?? 0) / (Number(totalsRow.modelRequests ?? 0) + Number(totalsRow.modelFailures ?? 0))) * 10_000) / 100
          : null,
        providers: providerRows,
        daily: daily.rows,
        members: { active: activeMembers, newLast30Days: Number(memberRow.newMembers30d ?? 0), activeLast30Days: activeMembers30d,
          activeRatePercent: activeMembers ? Math.round((activeMembers30d / activeMembers) * 10_000) / 100 : null },
        learning: learning.rows[0],
        agentPerformance: { ...agentRow,
          failureRatePercent: agentRuns + agentFailures ? Math.round((agentFailures / (agentRuns + agentFailures)) * 10_000) / 100 : null },
        quality: { averageJudgeAccuracy: totalsRow.averageJudgeAccuracy, averageJudgeSafety: totalsRow.averageJudgeSafety,
          averageJudgeHallucinationRisk: totalsRow.averageJudgeHallucinationRisk,
          highJudgeRiskEvaluations: totalsRow.highJudgeRiskEvaluations,
          interpretation: 'Model-judge estimates only; not ground-truth accuracy or a verified hallucination rate.' },
        revenue: { status: 'not_configured', currency: null, amount: null },
        cost: { status: 'not_metered', amount: null, currency: null },
        note: 'Operational counts come from tenant-scoped audit events and enrollment records. Judge scores are model estimates. Provider cost and revenue are unavailable until approved billing and price catalogs are connected.',
      };
    });
  }
}
