import { applyApiRole } from '../db-role';
import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { POSTGRES_POOL } from '../tokens';
import type { VaxiPrincipal } from '../auth/identity.service';

@Injectable()
export class TenantDatabaseService {
  constructor(@Inject(POSTGRES_POOL) private readonly postgres: Pool | null) {}

  async withUser<T>(principal: VaxiPrincipal, operation: (client: PoolClient) => Promise<T>): Promise<T> {
    return this.withContext(principal, undefined, operation);
  }

  async withTenant<T>(
    principal: VaxiPrincipal,
    tenantId: string,
    operation: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    return this.withContext(principal, tenantId, operation);
  }

  private async withContext<T>(
    principal: VaxiPrincipal,
    tenantId: string | undefined,
    operation: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (!this.postgres) throw new ServiceUnavailableException('VAXI data storage is not configured.');
    const client = await this.postgres.connect();
    try {
      await client.query('BEGIN');
      await applyApiRole(client);
      await client.query("SELECT set_config('app.user_id', $1, true)", [principal.userId]);
      if (tenantId) await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
