import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required for the Academy smoke check.');

const admin = new Client({ connectionString, application_name: 'vaxi-academy-smoke-admin' });
const ownerId = randomUUID();
const researcherId = randomUUID();
const learnerId = randomUUID();
const tenantA = randomUUID();
const tenantB = randomUUID();
const suffix = randomUUID().replaceAll('-', '').slice(0, 16);
const courseSlug = `smoke-course-${suffix}`;
const pathSlug = `smoke-path-${suffix}`;
const role = `vaxi_academy_${suffix}`;
const password = randomUUID();
let roleCreated = false;

async function setContext(client, userId, tenantId) {
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [userId, tenantId]);
}

try {
  await admin.connect();
  await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  roleCreated = true;
  await admin.query(`GRANT USAGE ON SCHEMA public TO "${role}"`);
  await admin.query(`GRANT SELECT ON tenant_memberships TO "${role}"`);
  await admin.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON courses, course_lessons, learning_paths, learning_path_courses TO "${role}"`);

  await admin.query(
    `INSERT INTO app_users (id, external_issuer, external_subject, email) VALUES
      ($1, 'https://academy-smoke.invalid', $2, $3),
      ($4, 'https://academy-smoke.invalid', $5, $6),
      ($7, 'https://academy-smoke.invalid', $8, $9)`,
    [ownerId, ownerId, `owner-${suffix}@invalid.test`, researcherId, researcherId, `researcher-${suffix}@invalid.test`,
      learnerId, learnerId, `learner-${suffix}@invalid.test`],
  );
  await admin.query(
    `INSERT INTO tenants (id, name, slug, created_by) VALUES
      ($1, 'Academy smoke A', $3, $2), ($4, 'Academy smoke B', $5, $2)`,
    [tenantA, ownerId, `academy-a-${suffix}`, tenantB, ownerId],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES
      ($1, $2, 'owner', 'active'), ($1, $3, 'researcher', 'active'), ($1, $4, 'learner', 'active')`,
    [tenantA, ownerId, researcherId, learnerId],
  );

  const app = new Client({ connectionString, application_name: 'vaxi-academy-smoke-app' });
  await app.connect();
  try {
    await app.query(`SET ROLE "${role}"`);
    await setContext(app, researcherId, tenantA);
    const course = await app.query(
      `INSERT INTO courses (tenant_id, slug, title, summary, level, estimated_minutes, objectives, status)
       VALUES ($1, $2, 'Academy smoke course', 'Tenant authoring smoke content.', 'beginner', 10, '[]'::jsonb, 'draft')
       RETURNING id`, [tenantA, courseSlug],
    );
    await app.query(
      `INSERT INTO course_lessons (course_id, position, title, content_markdown, assessment)
       VALUES ($1, 1, 'Smoke lesson', 'Academy tenant policy check.', '[]'::jsonb)`, [course.rows[0].id],
    );
    const path = await app.query(
      `INSERT INTO learning_paths (tenant_id, slug, title, summary, level, skill_tags, status)
       VALUES ($1, $2, 'Academy smoke path', 'Tenant path policy check.', 'beginner', '[]'::jsonb, 'draft')
       RETURNING id`, [tenantA, pathSlug],
    );
    await app.query(
      `INSERT INTO learning_path_courses (path_id, course_id, position, required) VALUES ($1, $2, 1, true)`,
      [path.rows[0].id, course.rows[0].id],
    );
    const owned = await app.query(
      `SELECT course.slug, lesson.title AS lesson_title, path.slug AS path_slug
       FROM courses course
       JOIN course_lessons lesson ON lesson.course_id = course.id
       JOIN learning_path_courses item ON item.course_id = course.id
       JOIN learning_paths path ON path.id = item.path_id
       WHERE course.slug = $1 AND path.slug = $2`, [courseSlug, pathSlug],
    );
    assert.equal(owned.rowCount, 1, 'A workspace researcher can author its own course, lessons, and path membership.');
    await app.query('COMMIT');

    await setContext(app, researcherId, tenantB);
    const hidden = await app.query(
      `SELECT slug FROM courses WHERE slug = $1
       UNION ALL SELECT slug FROM learning_paths WHERE slug = $2`, [courseSlug, pathSlug],
    );
    assert.equal(hidden.rowCount, 0, 'A different workspace cannot read another tenant’s Academy drafts.');
    const published = await app.query(`SELECT slug FROM courses WHERE slug = 'ai-foundations'`);
    assert.equal(published.rowCount, 1, 'The public published curriculum remains readable without workspace membership.');
    await app.query('COMMIT');

    await setContext(app, learnerId, tenantA);
    let learnerAuthorDenied = false;
    try {
      await app.query(
        `INSERT INTO courses (tenant_id, slug, title, summary, level, estimated_minutes, objectives, status)
         VALUES ($1, $2, 'Learner draft', 'Must be denied.', 'beginner', 10, '[]'::jsonb, 'draft')`,
        [tenantA, `learner-course-${suffix}`],
      );
    } catch (error) {
      learnerAuthorDenied = error?.code === '42501';
    }
    await app.query('ROLLBACK');
    assert.equal(learnerAuthorDenied, true, 'A learner cannot create workspace course drafts.');
  } finally {
    await app.end();
  }

  process.stdout.write('VAXI Academy smoke passed: researcher authoring, learner author denial, public curriculum access, and tenant isolation.\n');
} finally {
  if (admin._connected) {
    await admin.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]).catch(() => undefined);
    await admin.query('DELETE FROM app_users WHERE id = ANY($1::uuid[])', [[ownerId, researcherId, learnerId]]).catch(() => undefined);
    if (roleCreated) {
      await admin.query(`DROP OWNED BY "${role}"`).catch(() => undefined);
      await admin.query(`DROP ROLE IF EXISTS "${role}"`).catch(() => undefined);
    }
    await admin.end().catch(() => undefined);
  }
}
