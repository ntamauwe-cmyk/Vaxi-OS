import { Global, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient } from '@azure/storage-blob';
import { SecretClient } from '@azure/keyvault-secrets';
import { Client as ElasticsearchClient } from '@elastic/elasticsearch';
import { QdrantClient } from '@qdrant/js-client-rest';
import { Pool } from 'pg';
import { ClamAvScannerService } from './knowledge/clamav-scanner.service';
import {
  BLOB_SERVICE_CLIENT,
  AZURE_KEY_VAULT_CLIENT,
  ELASTICSEARCH_CLIENT,
  POSTGRES_POOL,
  QDRANT_CLIENT,
} from './tokens';

const logger = new Logger('DataPlane');

// Supabase's dedicated transaction endpoint requires IPv6. When configured,
// use the project's verified shared pooler for the matching direct endpoint.
function databaseConnectionString(): string | undefined {
  const value = process.env.DATABASE_URL;
  const poolerHost = process.env.SUPABASE_TRANSACTION_POOLER_HOST;
  if (!value || !poolerHost) return value;
  const url = new URL(value);
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
  if (!direct || url.username !== 'postgres' || !['', '5432', '6543'].includes(url.port)) return value;
  if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)) {
    throw new Error('Invalid Supabase transaction pooler host');
  }
  url.hostname = poolerHost;
  url.port = '6543';
  url.username = `postgres.${direct[1]}`;
  return url.toString();
}

const connectionString = databaseConnectionString();
// Log only the Supabase project ref (not a secret) so a wrong DATABASE_URL is diagnosable from runtime logs.
if (connectionString) {
  try {
    const url = new URL(connectionString);
    const ref = /^postgres\.([a-z0-9]+)$/.exec(decodeURIComponent(url.username))?.[1]
      ?? /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname)?.[1] ?? 'unknown';
    logger.log(`Database connection targets Supabase project ref ${ref}`);
  } catch {
    logger.warn('DATABASE_URL could not be parsed.');
  }
}
const postgresPool = connectionString
  ? new Pool({ connectionString, max: 20, connectionTimeoutMillis: 5_000 })
  : null;

const elasticsearchClient = process.env.ELASTICSEARCH_URL
  ? new ElasticsearchClient({
      node: process.env.ELASTICSEARCH_URL,
      ...(process.env.ELASTICSEARCH_API_KEY ? { auth: { apiKey: process.env.ELASTICSEARCH_API_KEY } } : {}),
    })
  : null;

const qdrantClient = process.env.QDRANT_URL
  ? new QdrantClient({
      url: process.env.QDRANT_URL,
      ...(process.env.QDRANT_API_KEY ? { apiKey: process.env.QDRANT_API_KEY } : {}),
    })
  : null;

const blobServiceClient = process.env.AZURE_STORAGE_CONNECTION_STRING
  ? BlobServiceClient.fromConnectionString(process.env.AZURE_STORAGE_CONNECTION_STRING)
  : process.env.AZURE_STORAGE_ACCOUNT_URL
    ? new BlobServiceClient(process.env.AZURE_STORAGE_ACCOUNT_URL, new DefaultAzureCredential())
    : null;

const keyVaultClient = process.env.AZURE_KEY_VAULT_URL
  ? new SecretClient(process.env.AZURE_KEY_VAULT_URL, new DefaultAzureCredential())
  : null;

class DataPlaneShutdown implements OnApplicationShutdown {
  constructor(
    private readonly postgres: Pool | null,
    private readonly elasticsearch: ElasticsearchClient | null,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([
      this.postgres?.end(),
      this.elasticsearch?.close(),
    ]);
  }
}

@Global()
@Module({
  providers: [
    { provide: POSTGRES_POOL, useValue: postgresPool },
    { provide: ELASTICSEARCH_CLIENT, useValue: elasticsearchClient },
    { provide: QDRANT_CLIENT, useValue: qdrantClient },
    { provide: BLOB_SERVICE_CLIENT, useValue: blobServiceClient },
    { provide: AZURE_KEY_VAULT_CLIENT, useValue: keyVaultClient },
    ClamAvScannerService,
    {
      provide: DataPlaneShutdown,
      useFactory: () => new DataPlaneShutdown(postgresPool, elasticsearchClient),
    },
  ],
  exports: [POSTGRES_POOL, ELASTICSEARCH_CLIENT, QDRANT_CLIENT, BLOB_SERVICE_CLIENT, AZURE_KEY_VAULT_CLIENT, ClamAvScannerService],
})
export class DataPlaneModule {}
