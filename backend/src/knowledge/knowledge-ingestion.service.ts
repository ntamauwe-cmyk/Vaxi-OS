import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { BlobServiceClient } from '@azure/storage-blob';
import type { QdrantClient } from '@qdrant/js-client-rest';
import type { VaxiPrincipal } from '../auth/identity.service';
import { TenantDatabaseService } from '../tenants/tenant-database.service';
import { BLOB_SERVICE_CLIENT, QDRANT_CLIENT } from '../tokens';
import { ClamAvScannerService } from './clamav-scanner.service';
import { KnowledgeEmbeddingsService } from './knowledge-embeddings.service';

const knowledgeAuthors = new Set(['owner', 'admin', 'developer', 'researcher']);
const logger = new Logger('KnowledgeIngestionService');
const collection = 'vaxi_knowledge_chunks';

function splitIntoChunks(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) throw new BadRequestException('Source files must contain searchable text.');
  const chunks: string[] = [];
  const size = 1_800;
  const overlap = 160;
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + size, normalized.length);
    if (end < normalized.length) {
      const boundary = normalized.lastIndexOf('\n', end);
      const paragraph = normalized.lastIndexOf('\n\n', end);
      const split = paragraph > start + size / 2 ? paragraph : boundary;
      if (split > start + size / 2) end = split;
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  if (!chunks.length || chunks.length > 128) throw new BadRequestException('Source produced an unsupported number of text chunks.');
  return chunks;
}

@Injectable()
export class KnowledgeIngestionService {
  constructor(
    private readonly database: TenantDatabaseService,
    private readonly scanner: ClamAvScannerService,
    private readonly embeddings: KnowledgeEmbeddingsService,
    @Inject(BLOB_SERVICE_CLIENT) private readonly blobService: BlobServiceClient | null,
    @Inject(QDRANT_CLIENT) private readonly qdrant: QdrantClient | null,
  ) {}

  async indexSource(principal: VaxiPrincipal, knowledgeBaseId: string, sourceId: string) {
    const tenantId = this.requireTenant(principal);
    this.requireAuthor(principal);
    if (!this.blobService) throw new ServiceUnavailableException('VAXI source storage is not configured.');

    const source = await this.database.withTenant(principal, tenantId, async (client) => {
      const selected = await client.query(
        `SELECT id, knowledge_base_id AS "knowledgeBaseId", file_name AS "fileName",
                content_type AS "contentType", blob_key AS "blobKey", checksum_sha256 AS "checksumSha256",
                status, processing_started_at AS "processingStartedAt"
         FROM knowledge_sources WHERE id = $1 AND knowledge_base_id = $2 AND tenant_id = $3 FOR UPDATE`,
        [sourceId, knowledgeBaseId, tenantId],
      );
      if (!selected.rows[0]) throw new NotFoundException('Knowledge source was not found in this workspace.');
      if (selected.rows[0].status === 'indexed') throw new ConflictException('This source is already indexed.');
      if (selected.rows[0].status === 'scanning' && selected.rows[0].processingStartedAt
          && Date.now() - new Date(selected.rows[0].processingStartedAt).getTime() < 15 * 60 * 1_000) {
        throw new ConflictException('This source is already being processed.');
      }
      await client.query(
        `UPDATE knowledge_sources SET status = 'scanning', failure_code = NULL, processing_started_at = now()
         WHERE id = $1 AND tenant_id = $2`,
        [sourceId, tenantId],
      );
      return selected.rows[0] as {
        id: string; knowledgeBaseId: string; fileName: string; contentType: string;
        blobKey: string; checksumSha256: string; status: string; processingStartedAt: string | null;
      };
    });

    const container = this.blobService.getContainerClient(process.env.AZURE_STORAGE_CONTAINER ?? 'vaxi-assets');
    let bytes: Buffer;
    try {
      bytes = await container.getBlockBlobClient(source.blobKey).downloadToBuffer(0, 64 * 1024);
    } catch {
      await this.markFailed(principal, sourceId, 'content_invalid');
      throw new ServiceUnavailableException('VAXI could not read the quarantined source.');
    }
    const checksum = createHash('sha256').update(bytes).digest('hex');
    if (checksum !== source.checksumSha256) {
      await this.markFailed(principal, sourceId, 'checksum_mismatch');
      throw new ConflictException('The quarantined source checksum did not match its upload record.');
    }

    let scan: { clean: boolean; signatureVersion: string };
    try {
      scan = await this.scanner.scan(bytes);
    } catch (error) {
      await this.markFailed(principal, sourceId, 'scanner_unavailable', 'pending_scan');
      throw error;
    }
    if (!scan.clean) {
      await this.database.withTenant(principal, tenantId, async (client) => {
        await client.query(
          `UPDATE knowledge_sources SET status = 'rejected', scan_result = 'infected', processing_started_at = NULL,
             scan_engine = 'clamd', scan_signature_version = $3, scanned_at = now(), failure_code = NULL
           WHERE id = $1 AND tenant_id = $2`, [sourceId, tenantId, scan.signatureVersion],
        );
        await client.query(
          `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
           VALUES ($1, $2, 'knowledge_source.scan_rejected', 'knowledge_source', $3, 'denied', $4::jsonb)`,
          [tenantId, principal.userId, sourceId, JSON.stringify({ scanEngine: 'clamd' })],
        );
      });
      await container.getBlockBlobClient(source.blobKey).deleteIfExists().catch(() => undefined);
      return { id: sourceId, status: 'rejected', indexed: false };
    }

    await this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(
        `UPDATE knowledge_sources SET scan_result = 'clean', scan_engine = 'clamd',
           scan_signature_version = $3, scanned_at = now() WHERE id = $1 AND tenant_id = $2`,
        [sourceId, tenantId, scan.signatureVersion],
      );
    });

    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      await this.markFailed(principal, sourceId, 'content_invalid');
      throw new BadRequestException('Source content must be valid UTF-8 text.');
    }
    let chunks: string[];
    try {
      chunks = splitIntoChunks(text);
    } catch (error) {
      await this.markFailed(principal, sourceId, 'content_invalid');
      throw error;
    }

    let vectors: number[][];
    try {
      vectors = await this.embeddings.embed(chunks);
    } catch (error) {
      await this.markFailed(principal, sourceId, 'embedding_unavailable');
      throw error;
    }
    if (!this.qdrant) {
      await this.markFailed(principal, sourceId, 'index_unavailable');
      throw new ServiceUnavailableException('VAXI vector indexing is not configured.');
    }

    let points: Array<{ id: string; content: string; chunkIndex: number }>;
    try {
      points = await this.persistChunks(principal, tenantId, knowledgeBaseId, sourceId, chunks);
      await this.ensureCollection(vectors[0].length);
      await this.qdrant.upsert(collection, {
        wait: true,
        points: points.map((point, index) => ({
          id: point.id,
          vector: vectors[index],
          payload: {
            tenant_id: tenantId,
            knowledge_base_id: knowledgeBaseId,
            source_id: sourceId,
            chunk_id: point.id,
            chunk_index: point.chunkIndex,
          },
        })),
      });
    } catch {
      await this.markFailed(principal, sourceId, 'index_unavailable');
      logger.error('Knowledge vector indexing failed; provider details are omitted.');
      throw new ServiceUnavailableException('VAXI could not index this knowledge source.');
    }

    await this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(
        `UPDATE knowledge_chunks SET indexed_at = now() WHERE tenant_id = $1 AND source_id = $2`, [tenantId, sourceId],
      );
      await client.query(
        `UPDATE knowledge_sources SET status = 'indexed', failure_code = NULL, processing_started_at = NULL WHERE tenant_id = $1 AND id = $2`,
        [tenantId, sourceId],
      );
      await client.query(
        `UPDATE knowledge_bases SET status = 'ready', updated_at = now() WHERE tenant_id = $1 AND id = $2`,
        [tenantId, knowledgeBaseId],
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, outcome, details)
         VALUES ($1, $2, 'knowledge_source.indexed', 'knowledge_source', $3, 'success', $4::jsonb)`,
        [tenantId, principal.userId, sourceId, JSON.stringify({ chunkCount: points.length, scanEngine: 'clamd' })],
      );
    });
    return { id: sourceId, status: 'indexed', indexed: true, chunkCount: points.length };
  }

  async search(principal: VaxiPrincipal, knowledgeBaseId: string, query: string, requestedLimit = 8) {
    const tenantId = this.requireTenant(principal);
    if (!query?.trim() || query.length > 2_000) throw new BadRequestException('Search text must contain 1 to 2,000 characters.');
    const limit = Math.min(20, Math.max(1, requestedLimit));
    const base = await this.database.withTenant(principal, tenantId, async (client) => {
      const result = await client.query('SELECT id FROM knowledge_bases WHERE id = $1 AND tenant_id = $2', [knowledgeBaseId, tenantId]);
      if (!result.rows[0]) throw new NotFoundException('Knowledge base was not found in this workspace.');
      return result.rows[0];
    });
    if (!base) throw new NotFoundException('Knowledge base was not found in this workspace.');
    if (!this.qdrant) throw new ServiceUnavailableException('VAXI vector search is not configured.');
    const [vector] = await this.embeddings.embed([query.trim()]);
    try {
      await this.ensureCollection(vector.length);
      const result = await this.qdrant.query(collection, {
        query: vector,
        limit,
        with_payload: true,
        filter: { must: [
          { key: 'tenant_id', match: { value: tenantId } },
          { key: 'knowledge_base_id', match: { value: knowledgeBaseId } },
        ] },
      });
      const matches = result.points.map((point) => ({ id: String(point.id), score: point.score ?? 0 }));
      if (!matches.length) return { results: [] };
      const authorized = await this.database.withTenant(principal, tenantId, async (client) => {
        const rows = await client.query(
          `SELECT chunk.vector_point_id AS id, chunk.content, chunk.chunk_index AS "chunkIndex",
                  source.id AS "sourceId", source.file_name AS "fileName"
           FROM knowledge_chunks chunk JOIN knowledge_sources source
             ON source.id = chunk.source_id AND source.tenant_id = chunk.tenant_id
           WHERE chunk.tenant_id = $1 AND chunk.knowledge_base_id = $2
             AND chunk.vector_point_id = ANY($3::uuid[]) AND chunk.indexed_at IS NOT NULL
             AND source.status = 'indexed'`,
          [tenantId, knowledgeBaseId, matches.map((match) => match.id)],
        );
        return rows.rows;
      });
      const rowsById = new Map(authorized.map((row) => [row.id, row]));
      return { results: matches.flatMap((match) => {
        const row = rowsById.get(match.id);
        return row ? [{ ...row, score: match.score, citation: { sourceId: row.sourceId, fileName: row.fileName, chunkIndex: row.chunkIndex } }] : [];
      }) };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException || error instanceof ServiceUnavailableException) throw error;
      logger.error('Knowledge retrieval failed; provider details are omitted.');
      throw new ServiceUnavailableException('VAXI could not search this knowledge base.');
    }
  }

  private async persistChunks(principal: VaxiPrincipal, tenantId: string, knowledgeBaseId: string, sourceId: string, chunks: string[]) {
    return this.database.withTenant(principal, tenantId, async (client) => {
      const points: Array<{ id: string; content: string; chunkIndex: number }> = [];
      for (let index = 0; index < chunks.length; index += 1) {
        const content = chunks[index];
        const checksum = createHash('sha256').update(content).digest('hex');
        const result = await client.query(
          `INSERT INTO knowledge_chunks
             (tenant_id, knowledge_base_id, source_id, chunk_index, content, content_sha256, vector_point_id)
           VALUES ($1, $2, $3, $4, $5, $6, gen_random_uuid())
           ON CONFLICT (tenant_id, source_id, chunk_index) DO UPDATE
             SET content = EXCLUDED.content, content_sha256 = EXCLUDED.content_sha256, indexed_at = NULL
           RETURNING vector_point_id AS id`,
          [tenantId, knowledgeBaseId, sourceId, index, content, checksum],
        );
        points.push({ id: result.rows[0].id, content, chunkIndex: index });
      }
      return points;
    });
  }

  private async ensureCollection(vectorSize: number) {
    if (!this.qdrant) throw new ServiceUnavailableException('VAXI vector indexing is not configured.');
    const existing = await this.qdrant.getCollections();
    if (!existing.collections.some((item) => item.name === collection)) {
      await this.qdrant.createCollection(collection, { vectors: { size: vectorSize, distance: 'Cosine' } });
    }
    const indexes: Array<[string, 'keyword']> = [
      ['tenant_id', 'keyword'], ['knowledge_base_id', 'keyword'], ['source_id', 'keyword'],
    ];
    for (const [field_name, field_schema] of indexes) {
      try {
        await this.qdrant.createPayloadIndex(collection, { field_name, field_schema, wait: true });
      } catch (error) {
        if (!String(error).toLowerCase().includes('already exists')) throw error;
      }
    }
  }

  private async markFailed(principal: VaxiPrincipal, sourceId: string, failureCode: string, status = 'failed') {
    const tenantId = this.requireTenant(principal);
    await this.database.withTenant(principal, tenantId, async (client) => {
      await client.query(
        `UPDATE knowledge_sources SET status = $3, failure_code = $4, processing_started_at = NULL WHERE id = $1 AND tenant_id = $2`,
        [sourceId, tenantId, status, failureCode],
      );
    });
  }

  private requireTenant(principal: VaxiPrincipal): string {
    if (!principal.tenantId) throw new BadRequestException('Select a workspace with the X-Tenant-ID header.');
    return principal.tenantId;
  }

  private requireAuthor(principal: VaxiPrincipal) {
    if (!knowledgeAuthors.has(principal.tenantRole ?? '')) {
      throw new ForbiddenException('Your workspace role cannot index knowledge sources.');
    }
  }
}
