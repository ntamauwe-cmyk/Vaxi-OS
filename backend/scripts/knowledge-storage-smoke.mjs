import { randomUUID } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required for the knowledge storage smoke check.');

const admin = new Client({ connectionString, application_name: 'vaxi-knowledge-storage-smoke-admin' });
const owner = randomUUID();
const learner = randomUUID();
const outsider = randomUUID();
const tenantA = randomUUID();
const tenantB = randomUUID();
const kbA = randomUUID();
const sourceA = randomUUID();
const keyA = `${tenantA}/${kbA}/${sourceA}.txt`;
const role = `vaxi_ks_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
const password = randomUUID();
let roleCreated = false;

async function asUser(app, userId, tenantId, work) {
  await app.query('BEGIN');
  try {
    await app.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [userId, tenantId]);
    return await work();
  } finally {
    await app.query('ROLLBACK');
  }
}

try {
  await admin.connect();
  await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  roleCreated = true;
  await admin.query(`GRANT USAGE ON SCHEMA public TO "${role}"`);
  await admin.query(`GRANT SELECT ON tenant_memberships, knowledge_sources TO "${role}"`);
  await admin.query(`GRANT SELECT, INSERT, DELETE ON knowledge_source_objects TO "${role}"`);

  for (const id of [owner, learner, outsider]) {
    await admin.query(
      `INSERT INTO app_users (id, external_issuer, external_subject, email)
       VALUES ($1, 'https://knowledge-storage-smoke.invalid', $2, $3)`, [id, id, `${id}@invalid.test`],
    );
  }
  await admin.query(
    `INSERT INTO tenants (id, name, slug, created_by) VALUES ($1, 'Storage smoke A', $3, $2), ($4, 'Storage smoke B', $5, $2)`,
    [tenantA, owner, `ks-a-${owner.slice(0, 8)}`, tenantB, `ks-b-${owner.slice(0, 8)}`],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
     VALUES ($1, $2, 'owner', 'active'), ($1, $3, 'learner', 'active'), ($4, $5, 'owner', 'active')`,
    [tenantA, owner, learner, tenantB, outsider],
  );
  await admin.query(`INSERT INTO knowledge_bases (id, tenant_id, created_by, name) VALUES ($1, $2, $3, 'Smoke KB')`, [kbA, tenantA, owner]);
  await admin.query(
    `INSERT INTO knowledge_sources (id, tenant_id, knowledge_base_id, created_by, file_name, content_type, blob_key, checksum_sha256)
     VALUES ($1, $2, $3, $4, 'smoke.txt', 'text/plain', $5, repeat('a', 64))`,
    [sourceA, tenantA, kbA, owner, keyA],
  );

  const app = new Client({ connectionString, application_name: 'vaxi-knowledge-storage-smoke-app' });
  await app.connect();
  try {
    await app.query(`SET ROLE "${role}"`);

    // Workspace owner stores and reads back exactly the bytes they uploaded.
    const content = Buffer.from('VAXI knowledge source text', 'utf8');
    await asUser(app, owner, tenantA, async () => {
      await app.query(`INSERT INTO knowledge_source_objects (tenant_id, blob_key, content_type, content) VALUES ($1, $2, 'text/plain', $3)`, [tenantA, keyA, content]);
      const read = await app.query('SELECT content FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key = $2', [tenantA, keyA]);
      if (read.rowCount !== 1 || !Buffer.from(read.rows[0].content).equals(content)) throw new Error('Owner could not read back the stored source bytes.');
    });
    await admin.query(`INSERT INTO knowledge_source_objects (tenant_id, blob_key, content_type, content) VALUES ($1, $2, 'text/plain', $3)`, [tenantA, keyA, content]);

    // A learner in the same workspace cannot read raw source contents.
    await asUser(app, learner, tenantA, async () => {
      const read = await app.query('SELECT 1 FROM knowledge_source_objects');
      if (read.rowCount !== 0) throw new Error('A learner read raw knowledge source contents.');
    });

    // A member of another workspace sees nothing, even when naming the tenant explicitly.
    await asUser(app, outsider, tenantB, async () => {
      const read = await app.query('SELECT 1 FROM knowledge_source_objects WHERE tenant_id = $1', [tenantA]);
      if (read.rowCount !== 0) throw new Error('Another workspace read this workspace source contents.');
    });
    await asUser(app, outsider, tenantA, async () => {
      const read = await app.query('SELECT 1 FROM knowledge_source_objects');
      if (read.rowCount !== 0) throw new Error('A non-member selecting this workspace read source contents.');
    });

    // Cross-tenant and non-author writes are rejected by row-level security.
    for (const [user, tenant, label] of [[outsider, tenantB, 'cross-tenant'], [learner, tenantA, 'learner']]) {
      let denied = false;
      await asUser(app, user, tenant, async () => {
        try {
          await app.query(`INSERT INTO knowledge_source_objects (tenant_id, blob_key, content_type, content) VALUES ($1, $2, 'text/plain', $3)`, [tenantA, `${keyA}.x`, content]);
        } catch (error) {
          denied = error?.code === '42501' || error?.code === '23503';
        }
      });
      if (!denied) throw new Error(`A ${label} source object write was not rejected.`);
    }

    // A non-author cannot delete source contents.
    await asUser(app, learner, tenantA, async () => {
      const removed = await app.query('DELETE FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key = $2', [tenantA, keyA]);
      if (removed.rowCount !== 0) throw new Error('A learner deleted knowledge source contents.');
    });
  } finally {
    await app.end();
  }

  // Deleting the source record removes its stored contents.
  await admin.query('DELETE FROM knowledge_sources WHERE id = $1', [sourceA]);
  const left = await admin.query('SELECT 1 FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key = $2', [tenantA, keyA]);
  if (left.rowCount !== 0) throw new Error('Stored contents survived deletion of their source record.');

  process.stdout.write('VAXI knowledge storage smoke passed: author read/write, learner and cross-tenant denial, and cascade delete.\n');
} finally {
  if (admin._connected) {
    await admin.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]).catch(() => undefined);
    await admin.query('DELETE FROM app_users WHERE id = ANY($1::uuid[])', [[owner, learner, outsider]]).catch(() => undefined);
    if (roleCreated) {
      await admin.query(`DROP OWNED BY "${role}"`).catch(() => undefined);
      await admin.query(`DROP ROLE IF EXISTS "${role}"`).catch(() => undefined);
    }
    await admin.end().catch(() => undefined);
  }
}
