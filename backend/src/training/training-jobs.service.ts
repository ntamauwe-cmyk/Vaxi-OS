import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import type { CreateTrainingJobDto } from './create-training-job.dto';
import { vaxiMetrics } from '../telemetry';
import { DomainEventsService } from '../events/domain-events.service';

const trainingAuthors = new Set(['owner', 'admin', 'developer', 'researcher']);
const executionMethods = new Set(['supervised_fine_tuning', 'preference_optimization']);

@Injectable()
export class TrainingJobsService {
  constructor(
    private readonly database: TenantDatabaseService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  datasets(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT source.id, source.file_name AS "fileName", base.name AS "knowledgeBaseName"
         FROM knowledge_sources source
         JOIN knowledge_bases base ON base.id = source.knowledge_base_id AND base.tenant_id = source.tenant_id
         WHERE source.tenant_id = $1 AND source.status = 'indexed'
         ORDER BY source.created_at DESC LIMIT 250`, [tenantId],
      );
      return result.rows;
    });
  }

  list(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT id, name, method, dataset_source_id AS "datasetSourceId",
                model_registry_id AS "modelRegistryId", status, config,
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM training_jobs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`, [tenantId],
      );
      return result.rows;
    });
  }

  async create(principal: VaxiPrincipal, input: CreateTrainingJobDto) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    if (input.method !== 'rag' && !input.datasetSourceId) {
      throw new BadRequestException('Select an indexed workspace dataset for this training method.');
    }
    if (executionMethods.has(input.method) && !input.modelRegistryId) {
      throw new BadRequestException('Select a model route before configuring fine-tuning.');
    }
    if (input.method === 'rag' && !input.datasetSourceId) {
      throw new BadRequestException('Select an indexed source or use the Knowledge workspace to create a RAG index.');
    }
    return this.database.withTenant(principal, tenantId, async (client) => {
      if (input.datasetSourceId) {
        const source = await client.query(
          `SELECT id FROM knowledge_sources WHERE id = $1 AND tenant_id = $2 AND status = 'indexed'`,
          [input.datasetSourceId, tenantId],
        );
        if (!source.rows[0]) throw new BadRequestException('Select an indexed dataset from this workspace.');
      }
      if (input.modelRegistryId) {
        const model = await client.query(
          `SELECT id, capabilities FROM model_registry WHERE id = $1 AND tenant_id = $2 AND status = 'active'`,
          [input.modelRegistryId, tenantId],
        );
        if (!model.rows[0]) throw new BadRequestException('Select an active model from this workspace.');
        if (executionMethods.has(input.method) && !(model.rows[0].capabilities as string[]).includes('fine_tuning')) {
          throw new BadRequestException('This model route has not been verified for fine-tuning. Register a provider with that capability first.');
        }
      }
      const created = await client.query(
        `INSERT INTO training_jobs
          (tenant_id, created_by, name, method, dataset_source_id, model_registry_id, config, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'draft')
         RETURNING id, name, method, dataset_source_id AS "datasetSourceId",
                   model_registry_id AS "modelRegistryId", config, status, created_at AS "createdAt"`,
        [tenantId, principal.userId, input.name, input.method, input.datasetSourceId ?? null,
         input.modelRegistryId ?? null, JSON.stringify({ epochs: input.epochs ?? 3, learningRateMultiplierPercent: input.learningRateMultiplierPercent ?? 100 })],
      );
      await this.audit(client, tenantId, principal.userId, 'training_job.created', created.rows[0].id);
      await this.domainEvents.append(client, {
        tenantId,
        actorId: principal.userId,
        aggregateType: 'training_job',
        aggregateId: created.rows[0].id,
        eventType: 'training_job.created',
        payload: { method: input.method },
      });
      vaxiMetrics.trainingJob('created');
      return created.rows[0];
    });
  }

  async start(principal: VaxiPrincipal, jobId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    const job = await this.database.withTenant(principal, tenantId, async (client) => {
      const selected = await client.query(
        `SELECT job.id, job.name, job.method, job.dataset_source_id AS "datasetSourceId",
                job.model_registry_id AS "modelRegistryId", job.status,
                source.knowledge_base_id AS "knowledgeBaseId", source.status AS "sourceStatus",
                source.file_name AS "fileName", source.blob_key AS "blobKey", source.checksum_sha256 AS "checksumSha256",
                model.capabilities, model.provider_model_id AS "providerModelId"
         FROM training_jobs job LEFT JOIN knowledge_sources source
           ON source.id = job.dataset_source_id AND source.tenant_id = job.tenant_id
         LEFT JOIN model_registry model ON model.id = job.model_registry_id AND model.tenant_id = job.tenant_id
         WHERE job.id = $1 AND job.tenant_id = $2 FOR UPDATE OF job`, [jobId, tenantId],
      );
      const row = selected.rows[0];
      if (!row) throw new NotFoundException('Training job was not found in this workspace.');
      if (row.status !== 'draft' && row.status !== 'failed') throw new ConflictException('Only draft or failed training jobs can be started.');
      if (!row.datasetSourceId || !row.blobKey || !row.checksumSha256) throw new BadRequestException('This training job has no indexed dataset.');
      if (row.method !== 'rag' && (!row.modelRegistryId || !(row.capabilities as string[] ?? []).includes('fine_tuning'))) {
        throw new BadRequestException('The selected provider route is not verified for fine-tuning.');
      }
      if (row.method === 'rag') {
        if (row.sourceStatus !== 'indexed' || !row.knowledgeBaseId) {
          throw new BadRequestException('RAG setup requires a source already indexed in the selected workspace knowledge base.');
        }
        await client.query(`UPDATE training_jobs SET status = 'succeeded', updated_at = now() WHERE id = $1 AND tenant_id = $2`, [jobId, tenantId]);
        await this.audit(client, tenantId, principal.userId, 'training_job.completed', jobId);
        await this.domainEvents.append(client, {
          tenantId,
          actorId: principal.userId,
          aggregateType: 'training_job',
          aggregateId: jobId,
          eventType: 'training_job.completed',
          payload: { method: row.method, result: 'indexed_source_ready' },
        });
        vaxiMetrics.trainingJob('completed');
        return { id: jobId, status: 'succeeded', execution: 'The selected RAG source is already indexed and ready for Knowledge search. This did not train or fine-tune a model.' };
      }
      throw new ServiceUnavailableException('No provider-specific training worker is deployed. The job remains a draft; no dataset was sent and no provider charge was made.');
    });
    return job;
  }

  async cancel(principal: VaxiPrincipal, jobId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `UPDATE training_jobs SET status = 'cancelled', updated_at = now()
         WHERE id = $1 AND tenant_id = $2 AND status IN ('draft','queued','running')
         RETURNING id, status`, [jobId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('An active training job was not found in this workspace.');
      await this.audit(client, tenantId, principal.userId, 'training_job.cancelled', jobId);
        await this.domainEvents.append(client, {
          tenantId,
          actorId: principal.userId,
          aggregateType: 'training_job',
          aggregateId: jobId,
          eventType: 'training_job.cancelled',
          payload: { status: result.rows[0].status },
        });
      vaxiMetrics.trainingJob('cancelled');
      return result.rows[0];
    });
  }

  private async audit(client: { query: (sql: string, values?: unknown[]) => Promise<unknown> }, tenantId: string, actorId: string, action: string, resourceId: string) {
    await client.query(
      `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
       VALUES ($1, $2, $3, 'training_job', $4, 'success')`, [tenantId, actorId, action, resourceId],
    );
  }

  private requireAuthor(principal: VaxiPrincipal) {
    if (!trainingAuthors.has(principal.tenantRole ?? '')) throw new ForbiddenException('Your workspace role cannot manage training jobs.');
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }
}
