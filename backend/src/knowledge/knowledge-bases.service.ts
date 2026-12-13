import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { BlobServiceClient } from '@azure/storage-blob';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import { BLOB_SERVICE_CLIENT } from '../tokens';
import { DomainEventsService } from '../events/domain-events.service';
import type { CreateKnowledgeBaseDto } from './create-knowledge-base.dto';
import type { UploadKnowledgeSourceDto } from './upload-knowledge-source.dto';

const knowledgeAuthors = new Set(['owner', 'admin', 'developer', 'researcher']);
const logger = new Logger('KnowledgeBasesService');
const sourceSizeLimit = 64 * 1024;
const sourceExtensions = { 'text/plain': 'txt', 'text/markdown': 'md', 'text/csv': 'csv', 'application/json': 'json' } as const;

@Injectable()
export class KnowledgeBasesService {
  constructor(
    private readonly database: TenantDatabaseService,
    @Inject(BLOB_SERVICE_CLIENT) private readonly blobService: BlobServiceClient | null,
    private readonly domainEvents: DomainEventsService,
  ) {}

  list(principal: VaxiPrincipal) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT base.id, base.name, base.description, base.status,
                base.created_at AS "createdAt", count(source.id)::int AS "sourceCount"
         FROM knowledge_bases base
         LEFT JOIN knowledge_sources source
           ON source.knowledge_base_id = base.id AND source.tenant_id = base.tenant_id
         WHERE base.tenant_id = $1
         GROUP BY base.id ORDER BY base.created_at DESC LIMIT 100`,
        [tenantId],
      );
      return result.rows;
    });
  }

  get(principal: VaxiPrincipal, knowledgeBaseId: string) {
    const tenantId = this.requireTenant(principal);
    return this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query(
        `SELECT id, name, description, status, created_at AS "createdAt", updated_at AS "updatedAt"
         FROM knowledge_bases WHERE id = $1 AND tenant_id = $2`,
        [knowledgeBaseId, tenantId],
      );
      if (!result.rows[0]) throw new NotFoundException('Knowledge base was not found in this workspace.');
      const sources = await client.query(
        `SELECT id, file_name AS "fileName", content_type AS "contentType", status,
                failure_code AS "failureCode", scan_result AS "scanResult", scanned_at AS "scannedAt",
                created_at AS "createdAt"
         FROM knowledge_sources WHERE knowledge_base_id = $1 AND tenant_id = $2
         ORDER BY created_at DESC LIMIT 250`,
        [knowledgeBaseId, tenantId],
      );
      return { ...result.rows[0], sources: sources.rows };
    });
  }

  create(principal: VaxiPrincipal, input: CreateKnowledgeBaseDto) {
    const tenantId = this.requireTenant(principal);
    if (!knowledgeAuthors.has(principal.tenantRole ?? '')) {
      throw new ForbiddenException('Your workspace role cannot create knowledge bases.');
    }
    return this.database.withTenant(principal, tenantId, async (client) => {
      const created = await client.query(
        `INSERT INTO knowledge_bases (tenant_id, created_by, name, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (tenant_id, name) DO NOTHING
         RETURNING id, name, description, status, created_at AS "createdAt"`,
        [tenantId, principal.userId, input.name, input.description ?? ''],
      );
      if (!created.rows[0]) throw new ConflictException('A knowledge base with this name already exists.');
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome)
         VALUES ($1, $2, 'knowledge_base.created', 'knowledge_base', $3, 'success')`,
        [tenantId, principal.userId, created.rows[0].id],
      );
      await this.domainEvents.append(client, {
        tenantId, actorId: principal.userId, aggregateType: 'knowledge_base', aggregateId: created.rows[0].id,
        eventType: 'knowledge_base.created', payload: { name: created.rows[0].name },
      });
      return created.rows[0];
    });
  }

  async uploadSource(principal: VaxiPrincipal, knowledgeBaseId: string, input: UploadKnowledgeSourceDto) {
    const tenantId = this.requireTenant(principal);
    if (!knowledgeAuthors.has(principal.tenantRole ?? '')) {
      throw new ForbiddenException('Your workspace role cannot upload knowledge sources.');
    }
    if (!this.blobService) throw new ServiceUnavailableException('VAXI source storage is not configured.');

    const encoded = input.contentBase64;
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      throw new BadRequestException('Source content must be valid base64 encoded UTF-8 text.');
    }
    const bytes = Buffer.from(encoded, 'base64');
    if (!bytes.length || bytes.length > sourceSizeLimit || bytes.toString('base64') !== encoded) {
      throw new BadRequestException(`Source files must contain between 1 byte and ${sourceSizeLimit} bytes.`);
    }
    let sourceText: string;
    try {
      sourceText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new BadRequestException('Source content must be valid UTF-8 text.');
    }
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(sourceText)) {
      throw new BadRequestException('Source text contains unsupported control characters.');
    }
    if (input.contentType === 'application/json') {
      try {
        JSON.parse(sourceText);
      } catch {
        throw new BadRequestException('JSON source files must contain valid JSON.');
      }
    }

    await this.database.withTenant(principal, tenantId, async (client) => {
      const base = await client.query(
        `SELECT id FROM knowledge_bases WHERE id = $1 AND tenant_id = $2`, [knowledgeBaseId, tenantId],
      );
      if (!base.rows[0]) throw new NotFoundException('Knowledge base was not found in this workspace.');
    });

    const containerName = process.env.AZURE_STORAGE_CONTAINER ?? 'vaxi-assets';
    const sourceId = randomUUID();
    const fileName = input.fileName.replace(/[\\/\u0000-\u001f]/g, '_').trim().slice(0, 180) || 'source';
    const checksum = createHash('sha256').update(bytes).digest('hex');
    const blobKey = `${tenantId}/${knowledgeBaseId}/${sourceId}.${sourceExtensions[input.contentType]}`;
    const container = this.blobService.getContainerClient(containerName);
    const blob = container.getBlockBlobClient(blobKey);
    let uploaded = false;

    try {
      await container.createIfNotExists();
      uploaded = true;
      await blob.uploadData(bytes, {
        blobHTTPHeaders: { blobContentType: input.contentType, blobCacheControl: 'no-store' },
      });
      return await this.database.withTenant(principal, tenantId, async (client) => {
        const inserted = await client.query(
          `INSERT INTO knowledge_sources
            (id, tenant_id, knowledge_base_id, created_by, file_name, content_type, blob_key, checksum_sha256, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending_scan')
           RETURNING id, file_name AS "fileName", content_type AS "contentType", checksum_sha256 AS "checksumSha256", status, created_at AS "createdAt"`,
          [sourceId, tenantId, knowledgeBaseId, principal.userId, fileName, input.contentType, blobKey, checksum],
        );
        await client.query(
          `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
           VALUES ($1, $2, 'knowledge_source.uploaded', 'knowledge_source', $3, 'success', $4::jsonb)`,
          [tenantId, principal.userId, sourceId, JSON.stringify({ contentType: input.contentType, bytes: bytes.length, checksumSha256: checksum, status: 'pending_scan' })],
        );
        await this.domainEvents.append(client, {
          tenantId, actorId: principal.userId, aggregateType: 'knowledge_base', aggregateId: knowledgeBaseId,
          eventType: 'knowledge_source.uploaded',
          payload: { sourceId, contentType: input.contentType, bytes: bytes.length, checksumSha256: checksum },
        });
        return { ...inserted.rows[0], scanRequired: true, indexed: false };
      });
    } catch (error) {
      if (uploaded) await blob.deleteIfExists().catch(() => undefined);
      if (error instanceof NotFoundException || error instanceof ForbiddenException || error instanceof BadRequestException) throw error;
      logger.error('Knowledge source upload failed; storage details are omitted.');
      throw new ServiceUnavailableException('VAXI could not store this knowledge source.');
    }
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }
}
