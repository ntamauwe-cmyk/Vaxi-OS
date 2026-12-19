import { applyApiRole } from '../db-role';
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../tokens';
import type { AuthenticatedPrincipal } from './oidc-token-verifier.service';

const tenantIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const logger = new Logger('IdentityService');

export type VaxiPrincipal = AuthenticatedPrincipal & {
  userId: string;
  tenantId?: string;
  tenantRole?: string;
};

@Injectable()
export class IdentityService {
  constructor(@Inject(POSTGRES_POOL) private readonly postgres: Pool | null) {}

  async resolvePrincipal(external: AuthenticatedPrincipal, requestedTenantId?: string): Promise<VaxiPrincipal> {
    if (!this.postgres) throw new ServiceUnavailableException('Identity storage is not configured.');
    if (requestedTenantId && !tenantIdPattern.test(requestedTenantId)) {
      throw new ForbiddenException('The requested workspace is not available to this account.');
    }

    const client = await this.postgres.connect();
    try {
      await client.query('BEGIN');
      await applyApiRole(client);
      await client.query(
        "SELECT set_config('app.oidc_issuer', $1, true), set_config('app.oidc_subject', $2, true)",
        [external.issuer, external.subject],
      );
      const result = await client.query<{ id: string }>(
        `INSERT INTO app_users (external_issuer, external_subject, email)
         VALUES ($1, $2, $3)
         ON CONFLICT (external_issuer, external_subject)
         DO UPDATE SET email = COALESCE(EXCLUDED.email, app_users.email), updated_at = now()
         WHERE app_users.status = 'active'
         RETURNING id`,
        [external.issuer, external.subject, external.email ?? null],
      );
      const user = result.rows[0];
      if (!user) throw new ForbiddenException('This VAXI account is unavailable.');

      await client.query("SELECT set_config('app.user_id', $1, true)", [user.id]);
      let tenantRole: string | undefined;
      if (requestedTenantId) {
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [requestedTenantId]);
        const membership = await client.query<{ role: string }>(
          `SELECT role FROM tenant_memberships
           WHERE tenant_id = $1 AND user_id = $2 AND status = 'active'`,
          [requestedTenantId, user.id],
        );
        tenantRole = membership.rows[0]?.role;
        if (!tenantRole) throw new ForbiddenException('The requested workspace is not available to this account.');
      }

      await client.query('COMMIT');
      return {
        ...external,
        userId: user.id,
        ...(requestedTenantId ? { tenantId: requestedTenantId, tenantRole } : {}),
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (error instanceof ForbiddenException) throw error;
      logger.error('Identity persistence failed; database details are omitted.');
      throw new ServiceUnavailableException('VAXI identity storage is unavailable.');
    } finally {
      client.release();
    }
  }
}
