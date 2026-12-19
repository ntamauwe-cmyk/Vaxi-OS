// Runs the real API services with VAXI_API_DB_ROLE set, against a connection that CAN bypass RLS,
// to prove every request transaction drops to the non-bypass runtime role and the flows still work.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';

process.env.VAXI_API_DB_ROLE ??= 'vaxi_api';
const require = createRequire(import.meta.url);
const { IdentityService } = require('../dist/auth/identity.service.js');
const { TenantDatabaseService } = require('../dist/tenants/tenant-database.service.js');
const { DomainEventsService } = require('../dist/events/domain-events.service.js');
const { CoursesService } = require('../dist/courses/courses.service.js');
const { KnowledgeBasesService } = require('../dist/knowledge/knowledge-bases.service.js');
const { KnowledgeIngestionService } = require('../dist/knowledge/knowledge-ingestion.service.js');
const { ClamAvScannerService } = require('../dist/knowledge/clamav-scanner.service.js');
const { ModelGatewayService } = require('../dist/models/model-gateway.service.js');

const { Pool, Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required for the API role smoke check.');
delete process.env.CLAMAV_HOST;

const messageMatches = (pattern) => (error) => pattern.test(String(error?.message ?? error));
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const issuer = `https://api-role-smoke-${suffix}.invalid`;
const pool = new Pool({ connectionString, max: 4 });
const admin = new Client({ connectionString });
const createdTenants = [];

const identity = new IdentityService(pool);
const database = new TenantDatabaseService(pool);
const events = new DomainEventsService();
const courses = new CoursesService(database, pool, events);
const bases = new KnowledgeBasesService(database, events);
const embeddings = { embed: async (texts) => texts.map((text) => [text.length % 7 + 1, text.includes('vaccine') ? 5 : 0.1, 0.3]) };
const ingestion = new KnowledgeIngestionService(database, new ClamAvScannerService(), embeddings);
const models = new ModelGatewayService(database, null, events);

async function member(subject, role, tenantId) {
  const first = await identity.resolvePrincipal({ issuer, subject, email: `${subject}@invalid.test` });
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES ($1, $2, $3, 'active')`,
    [tenantId, first.userId, role],
  );
  return identity.resolvePrincipal({ issuer, subject, email: `${subject}@invalid.test` }, tenantId);
}

try {
  await admin.connect();

  // The runtime role exists, cannot bypass RLS, and cannot read secrets or rate-limit rows.
  const roleRow = (await admin.query("SELECT rolbypassrls, rolcanlogin, rolsuper FROM pg_roles WHERE rolname = 'vaxi_api'")).rows[0];
  assert.deepEqual(roleRow, { rolbypassrls: false, rolcanlogin: false, rolsuper: false }, 'vaxi_api must not bypass RLS, log in, or be superuser');
  await assert.rejects(() => pool.query('BEGIN; SET LOCAL ROLE vaxi_api; SELECT * FROM rate_limit_counters'), messageMatches(/permission denied/));
  await pool.query('ROLLBACK').catch(() => undefined);

  // Sign-in: a brand new verified identity is created under the runtime role.
  const probe = await identity.resolvePrincipal({ issuer, subject: `probe-${suffix}`, email: `probe-${suffix}@invalid.test` });
  assert.ok(probe.userId, 'new identity was not created under the runtime role');

  // Two workspaces, each with its own owner.
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  for (const [id, slug] of [[tenantA, 'a'], [tenantB, 'b']]) {
    await admin.query(`INSERT INTO tenants (id, name, slug, created_by) VALUES ($1, $2, $3, $4)`, [id, `API role ${slug}`, `arole-${slug}-${suffix}`, probe.userId]);
    createdTenants.push(id);
  }
  const ownerA = await member(`owner-a-${suffix}`, 'owner', tenantA);
  const ownerB = await member(`owner-b-${suffix}`, 'owner', tenantB);
  const learnerA = await member(`learner-a-${suffix}`, 'learner', tenantA);
  assert.equal(ownerA.tenantRole, 'owner');
  await assert.rejects(() => identity.resolvePrincipal({ issuer, subject: `owner-a-${suffix}` }, tenantB), messageMatches(/not available/));

  // Public catalog reads work without a tenant context.
  assert.ok(Array.isArray(await courses.list()), 'public course list failed under the runtime role');
  await courses.paths();

  // Knowledge flow: create, upload, scan, index, search, storage.
  const base = await bases.create(ownerA, { name: `Role smoke ${suffix}`, description: 'api role smoke' });
  await assert.rejects(async () => bases.create(learnerA, { name: `Denied ${suffix}`, description: '' }), messageMatches(/cannot create/));
  const text = 'Vaccine storage policy: keep doses cold.\n\nSecond paragraph about audits.';
  const upload = await bases.uploadSource(ownerA, base.id, { fileName: 'policy.txt', contentType: 'text/plain', contentBase64: Buffer.from(text).toString('base64') });
  assert.equal(upload.status, 'pending_scan');
  const stored = await admin.query('SELECT content FROM knowledge_source_objects WHERE tenant_id = $1', [tenantA]);
  assert.equal(stored.rowCount, 1);
  assert.equal(Buffer.from(stored.rows[0].content).toString('utf8'), text);

  const bad = await bases.uploadSource(ownerA, base.id, { fileName: 'eicar.txt', contentType: 'text/plain', contentBase64: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*').toString('base64') });
  const rejected = await ingestion.indexSource(ownerA, base.id, bad.id);
  assert.equal(rejected.status, 'rejected');
  assert.equal((await admin.query('SELECT scan_engine FROM knowledge_sources WHERE id = $1', [bad.id])).rows[0].scan_engine, 'vaxi-text-policy');
  assert.equal((await admin.query('SELECT 1 FROM knowledge_source_objects WHERE tenant_id = $1 AND blob_key LIKE $2', [tenantA, `%${bad.id}%`])).rowCount, 0, 'rejected content must be deleted');

  const vectorAvailable = (await admin.query("SELECT 1 FROM pg_extension WHERE extname = 'vector'")).rowCount === 1;
  if (vectorAvailable) {
    const indexed = await ingestion.indexSource(ownerA, base.id, upload.id);
    assert.equal(indexed.status, 'indexed');
    const found = await ingestion.search(ownerA, base.id, 'vaccine doses', 5);
    assert.ok(found.results.length >= 1 && found.results[0].fileName === 'policy.txt', 'vector search returned no cited result');
    await assert.rejects(() => ingestion.search(ownerB, base.id, 'vaccine doses', 5), messageMatches(/not found/));
  } else {
    process.stdout.write('pgvector not installed in this database: skipped index and search steps.\n');
  }

  // Isolation under the runtime role: workspace B sees nothing of A's data.
  const listedB = await bases.list(ownerB);
  assert.equal(listedB.length, 0, 'workspace B listed workspace A knowledge bases');
  assert.equal((await bases.list(learnerA)).length, 1, 'a workspace member should see their workspace knowledge bases');
  const asB = await database.withTenant(ownerB, tenantB, (client) => client.query('SELECT count(*)::int AS n FROM knowledge_source_objects'));
  assert.equal(asB.rows[0].n, 0, 'workspace B read workspace A stored sources');
  const learnerObjects = await database.withTenant(learnerA, tenantA, (client) => client.query('SELECT count(*)::int AS n FROM knowledge_source_objects'));
  assert.equal(learnerObjects.rows[0].n, 0, 'a learner read raw source contents');
  // Forgetting the tenant filter still cannot cross workspaces, because RLS is now enforced.
  const crossRead = await database.withTenant(ownerB, tenantB, (client) => client.query('SELECT count(*)::int AS n FROM knowledge_bases'));
  assert.equal(crossRead.rows[0].n, 0, 'an unfiltered query leaked another workspace');

  // Budget flow.
  const usage = await models.usage(ownerA);
  assert.equal(usage.requests, 0);

  process.stdout.write('VAXI API role smoke passed: sign-in, catalog, knowledge flow, isolation and budgets run under the non-bypass role.\n');
} finally {
  await admin.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [createdTenants]).catch(() => undefined);
  await admin.query('DELETE FROM app_users WHERE external_issuer = $1', [issuer]).catch(() => undefined);
  await pool.end().catch(() => undefined);
  await admin.end().catch(() => undefined);
}
