import { Inject, Injectable, Logger } from '@nestjs/common';
import type { BlobServiceClient } from '@azure/storage-blob';
import type { Client as ElasticsearchClient } from '@elastic/elasticsearch';
import type { Pool } from 'pg';
import { ClamAvScannerService } from '../knowledge/clamav-scanner.service';
import {
  BLOB_SERVICE_CLIENT,
  ELASTICSEARCH_CLIENT,
  POSTGRES_POOL,
} from '../tokens';

export type DependencyState = 'ok' | 'unavailable' | 'not_configured';
export type DependencyCheck = { name: string; status: DependencyState };

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(POSTGRES_POOL) private readonly postgres: Pool | null,
    @Inject(ELASTICSEARCH_CLIENT) private readonly elasticsearch: ElasticsearchClient | null,
    @Inject(BLOB_SERVICE_CLIENT) private readonly blobService: BlobServiceClient | null,
    private readonly scanner: ClamAvScannerService,
  ) {}

  async inspectDependencies(): Promise<DependencyCheck[]> {
    const checks = await Promise.all([
      this.check('postgresql', this.postgres ? () => this.postgres!.query('SELECT 1') : null),
      this.check('elasticsearch', this.elasticsearch ? () => this.elasticsearch!.cluster.health() : null),
      this.check('pgvector', this.postgres ? async () => {
        const result = await this.postgres!.query("SELECT 1 FROM pg_extension WHERE extname = 'vector'");
        if (!result.rowCount) throw new Error('vector_extension_missing');
      } : null),
      this.check('azure_blob', this.blobService ? () => this.blobService!.getAccountInfo() : null),
      this.check('clamav', process.env.CLAMAV_HOST ? () => this.scanner.ping() : null),
    ]);
    return checks;
  }

  private async check(name: string, probe: (() => Promise<unknown>) | null): Promise<DependencyCheck> {
    if (!probe) return { name, status: 'not_configured' };
    try {
      await probe();
      return { name, status: 'ok' };
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(error.code) ? error.code : 'UNKNOWN';
      let diagnostic = '';
      if (name === 'postgresql') {
        try {
          const url = new URL(process.env.DATABASE_URL ?? '');
          const host = url.hostname.toLowerCase();
          const kind = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) ? 'supabase_pooler'
            : /^db\.[a-z0-9]+\.supabase\.co$/.test(host) ? 'supabase_direct' : 'other';
          const userMatches = decodeURIComponent(url.username) === 'postgres.htsiemxrslrznhqyrsmd';
          diagnostic = ` host_kind=${kind} port=${url.port === '6543' ? '6543' : url.port === '5432' ? '5432' : 'other'} expected_user=${userMatches} password_present=${Boolean(url.password)}`;
        } catch { diagnostic = ' invalid_connection_url'; }
      }
      this.logger.warn(`${name} health probe failed (${code})${diagnostic}; dependency details are omitted from the response.`);
      return { name, status: 'unavailable' };
    }
  }
}
