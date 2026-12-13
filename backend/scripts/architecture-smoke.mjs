import { randomUUID } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required for the architecture smoke check.');

const admin = new Client({ connectionString, application_name: 'vaxi-architecture-smoke-admin' });
const userId = randomUUID();
const tenantA = randomUUID();
const tenantB = randomUUID();
const eventA = randomUUID();
const eventB = randomUUID();
const role = `vaxi_arch_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
const password = randomUUID();
let roleCreated = false;

try {
  await admin.connect();
  await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  roleCreated = true;
  await admin.query(`GRANT USAGE ON SCHEMA public TO "${role}"`);
  await admin.query(`GRANT SELECT ON tenant_memberships, vaxi_domain_events, vaxi_workspace_activity_projection TO "${role}"`);
  await admin.query(`GRANT INSERT ON vaxi_domain_events TO "${role}"`);

  await admin.query(
    `INSERT INTO app_users (id, external_issuer, external_subject, email)
     VALUES ($1, 'https://architecture-smoke.invalid', $2, 'architecture-smoke@invalid.test')`,
    [userId, userId],
  );
  await admin.query(
    `INSERT INTO tenants (id, name, slug, created_by) VALUES
       ($1, 'Architecture smoke A', $3, $2),
       ($4, 'Architecture smoke B', $5, $2)`,
    [tenantA, userId, `arch-a-${userId.slice(0, 8)}`, tenantB, userId],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
     VALUES ($1, $2, 'owner', 'active')`,
    [tenantA, userId],
  );
  await admin.query(
    `INSERT INTO vaxi_domain_events
       (event_id, tenant_id, actor_id, aggregate_type, aggregate_id, stream_version, event_type, payload)
     VALUES ($1, $2, $3, 'tenant', $2, 1, 'tenant.created', '{"name":"A"}'),
            ($4, $5, $3, 'tenant', $5, 1, 'tenant.created', '{"name":"B"}')`,
    [eventA, tenantA, userId, eventB, tenantB],
  );

  const app = new Client({ connectionString, application_name: 'vaxi-architecture-smoke-app' });
  await app.connect();
  try {
    await app.query(`SET ROLE "${role}"`);
    await app.query('BEGIN');
    await app.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [userId, tenantA]);
    const own = await app.query(
      'SELECT event_id FROM vaxi_workspace_activity_projection ORDER BY event_id',
    );
    if (own.rowCount !== 1 || own.rows[0]?.event_id !== eventA) {
      throw new Error('Tenant A could not read exactly its own CQRS activity projection.');
    }
    await app.query('COMMIT');

    await app.query('BEGIN');
    await app.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [userId, tenantB]);
    const deniedRead = await app.query('SELECT event_id FROM vaxi_domain_events');
    if (deniedRead.rowCount !== 0) throw new Error('An unmembered tenant context read domain events.');
    await app.query('COMMIT');

    await app.query('BEGIN');
    await app.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [userId, tenantA]);
    let deniedWrite = false;
    try {
      await app.query(
        `INSERT INTO vaxi_domain_events
          (tenant_id, actor_id, aggregate_type, aggregate_id, stream_version, event_type, payload)
         VALUES ($1, $2, 'tenant', $1, 2, 'tenant.created', '{}')`,
        [tenantB, userId],
      );
    } catch (error) {
      deniedWrite = error?.code === '42501';
    }
    await app.query('ROLLBACK');
    if (!deniedWrite) throw new Error('Cross-tenant domain-event insertion was not rejected by RLS.');
  } finally {
    await app.end();
  }

  const listener = new Client({ connectionString, application_name: 'vaxi-architecture-smoke-listener' });
  await listener.connect();
  try {
    await listener.query('LISTEN vaxi_domain_events');
    let notificationResolve;
    const notification = new Promise((resolve) => { notificationResolve = resolve; });
    listener.once('notification', notificationResolve);
    await admin.query('BEGIN');
    await admin.query(
      `INSERT INTO vaxi_domain_events
         (tenant_id, actor_id, aggregate_type, aggregate_id, stream_version, event_type, payload)
       VALUES ($1, $2, 'tenant', $1, 2, 'tenant.created', '{}')`,
      [tenantA, userId],
    );
    const beforeCommit = await Promise.race([
      notification.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 100)),
    ]);
    if (beforeCommit) throw new Error('Domain-event notification arrived before transaction commit.');
    await admin.query('COMMIT');
    const payload = await Promise.race([
      notification.then((message) => message.payload),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Committed domain event notification timed out.')), 2_000)),
    ]);
    if (!payload) throw new Error('Committed domain event notification did not include its event id.');
  } finally {
    await listener.end();
  }

  process.stdout.write('VAXI architecture smoke passed: tenant RLS, CQRS projection, and commit-delayed event delivery.\n');
} finally {
  if (admin._connected) {
    await admin.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]).catch(() => undefined);
    await admin.query('DELETE FROM app_users WHERE id = $1', [userId]).catch(() => undefined);
    if (roleCreated) await admin.query(`DROP ROLE IF EXISTS "${role}"`).catch(() => undefined);
    await admin.end().catch(() => undefined);
  }
}
