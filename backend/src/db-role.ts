import type { Pool, PoolClient } from 'pg';

const rolePattern = /^[a-z_][a-z0-9_]{0,62}$/;

/** The non-bypass role every API transaction should run as, when configured. */
export function apiRoleName(): string | null {
  const role = process.env.VAXI_API_DB_ROLE?.trim();
  if (!role) return null;
  if (!rolePattern.test(role)) throw new Error('VAXI_API_DB_ROLE must be a simple lowercase role name.');
  return role;
}

/** Inside a transaction, drop to the runtime role so row-level security is enforced. */
export async function applyApiRole(client: Pick<PoolClient, 'query'>): Promise<void> {
  const role = apiRoleName();
  if (role) await client.query(`SET LOCAL ROLE "${role}"`);
}

/** Run a read-only operation without a tenant context, under the runtime role. */
export async function withApiRole<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>): Promise<T> {
  if (!apiRoleName()) return operation(pool as unknown as PoolClient);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await applyApiRole(client);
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
