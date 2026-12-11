import { Global, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient } from '@azure/storage-blob';
import { SecretClient } from '@azure/keyvault-secrets';
import { Client as ElasticsearchClient } from '@elastic/elasticsearch';
import { QdrantClient } from '@qdrant/js-client-rest';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { ClamAvScannerService } from './knowledge/clamav-scanner.service';
import {
  BLOB_SERVICE_CLIENT,
  AZURE_KEY_VAULT_CLIENT,
  ELASTICSEARCH_CLIENT,
  POSTGRES_POOL,
  QDRANT_CLIENT,
  REDIS_CLIENT,
} from './tokens';

const logger = new Logger('DataPlane');

const postgresPool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, max: 20, connectionTimeoutMillis: 2_000 })
  : null;

export const redisClient = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 })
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

if (redisClient) {
  redisClient.on('error', (error: Error) => logger.error(`Redis connection error: ${error.message}`));
}

class DataPlaneShutdown implements OnApplicationShutdown {
  constructor(
    private readonly postgres: Pool | null,
    private readonly redis: Redis | null,
    private readonly elasticsearch: ElasticsearchClient | null,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([
      this.postgres?.end(),
      this.redis?.quit(),
      this.elasticsearch?.close(),
    ]);
  }
}

@Global()
@Module({
  providers: [
    { provide: POSTGRES_POOL, useValue: postgresPool },
    { provide: REDIS_CLIENT, useValue: redisClient },
    { provide: ELASTICSEARCH_CLIENT, useValue: elasticsearchClient },
    { provide: QDRANT_CLIENT, useValue: qdrantClient },
    { provide: BLOB_SERVICE_CLIENT, useValue: blobServiceClient },
    { provide: AZURE_KEY_VAULT_CLIENT, useValue: keyVaultClient },
    ClamAvScannerService,
    {
      provide: DataPlaneShutdown,
      useFactory: () => new DataPlaneShutdown(postgresPool, redisClient, elasticsearchClient),
    },
  ],
  exports: [POSTGRES_POOL, REDIS_CLIENT, ELASTICSEARCH_CLIENT, QDRANT_CLIENT, BLOB_SERVICE_CLIENT, AZURE_KEY_VAULT_CLIENT, ClamAvScannerService],
})
export class DataPlaneModule {}
