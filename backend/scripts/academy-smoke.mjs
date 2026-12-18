import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';

const require = createRequire(import.meta.url);
const { CoursesService } = require('../dist/courses/courses.service.js');
const { TenantDatabaseService } = require('../dist/tenants/tenant-database.service.js');
const { DomainEventsService } = require('../dist/events/domain-events.service.js');
const { ResearchService } = require('../dist/research/research.service.js');
const { Client, Pool } = pg;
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
const serviceCourseSlug = `service-course-${suffix}`;
const servicePathSlug = `service-path-${suffix}`;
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
  await admin.query(`GRANT SELECT, INSERT, UPDATE ON learning_enrollments, lesson_progress, course_project_submissions TO "${role}"`);
  await admin.query(`GRANT SELECT, INSERT ON lesson_attempts, learning_certificates TO "${role}"`);
  await admin.query(`GRANT INSERT ON audit_events TO "${role}"`);
  await admin.query(`GRANT SELECT, INSERT ON vaxi_domain_events, vaxi_workspace_activity_projection TO "${role}"`);
  await admin.query(`GRANT USAGE, SELECT ON SEQUENCE audit_events_id_seq TO "${role}"`);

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

  const servicePool = new Pool({ connectionString, user: role, password, application_name: 'vaxi-academy-smoke-service', max: 2 });
  const tenantDatabase = new TenantDatabaseService(servicePool);
  const domainEvents = new DomainEventsService();
  const academy = new CoursesService(tenantDatabase, servicePool, domainEvents);
  const researcher = { userId: researcherId, tenantId: tenantA, tenantRole: 'researcher' };
  const learner = { userId: learnerId, tenantId: tenantA, tenantRole: 'learner' };
  try {
    await academy.createAuthoredCourse(researcher, {
      slug: serviceCourseSlug,
      title: 'Academy service smoke course',
      summary: 'End-to-end learner and certificate verification.',
      level: 'beginner',
      estimatedMinutes: 10,
      objectives: ['Complete a knowledge check'],
      status: 'draft',
      lessons: [{
        title: 'Service-backed lesson',
        contentMarkdown: 'This lesson verifies the Academy service against PostgreSQL.',
        projectPrompt: 'Describe how you would check a generated answer against its source evidence.',
        assessment: [{
          id: 'knowledge-check', question: 'What verifies a generated claim?',
          options: ['Fluent wording', 'Suitable evidence'], answerIndex: 1,
          explanation: 'Important claims require suitable supporting evidence.',
        }],
      }],
    });
    const published = await academy.updateAuthoredCourse(researcher, serviceCourseSlug, { status: 'published' });
    assert.equal(published.status, 'published', 'A complete course can be published.');
    await academy.createAuthoredPath(researcher, {
      slug: servicePathSlug,
      title: 'Academy service smoke path',
      summary: 'One-course learner journey.',
      level: 'beginner',
      skillTags: ['verification'],
      courseSlugs: [serviceCourseSlug],
      status: 'draft',
    });
    const publishedPath = await academy.updateAuthoredPath(researcher, servicePathSlug, { status: 'published' });
    assert.equal(publishedPath.status, 'published', 'A path containing a published course can be published.');

    const enrollment = await academy.enrollPath(learner, servicePathSlug);
    assert.equal(enrollment.enrolledCourses, 1, 'A learner can enroll in a learning path.');
    let course = await academy.get(learner, serviceCourseSlug);
    assert.equal(course.lessons.length, 1);
    assert.equal(Object.hasOwn(course.lessons[0].assessment[0], 'answerIndex'), false, 'The learner view does not expose assessment answers.');

    const submission = await academy.submitProject(learner, serviceCourseSlug, course.lessons[0].id, {
      submissionMarkdown: 'I would compare each important generated claim with the source evidence and record what supports it.',
    });
    assert.equal(submission.status, 'submitted', 'A learner can submit lesson project work.');
    const queue = await academy.projectSubmissions(researcher);
    const queued = queue.find((item) => item.id === submission.id);
    assert.ok(queued, 'A workspace researcher can see learner project work.');
    await academy.reviewProject(researcher, submission.id, {
      status: 'reviewed', reviewerFeedback: 'The evidence-checking steps are clear and actionable.',
    });
    course = await academy.get(learner, serviceCourseSlug);
    assert.equal(course.lessons[0].projectSubmission.reviewerFeedback, 'The evidence-checking steps are clear and actionable.');

    const lessonId = course.lessons[0].id;
    const failed = await academy.submit(learner, serviceCourseSlug, lessonId, {
      answers: [{ questionId: 'knowledge-check', answerIndex: 0 }],
    });
    assert.equal(failed.passed, false, 'An incorrect assessment response is not passed.');
    assert.equal((await academy.overview(learner)).adaptiveRecommendation.courseSlug, serviceCourseSlug,
      'The latest failed attempt recommends the course for review.');
    const passed = await academy.submit(learner, serviceCourseSlug, lessonId, {
      answers: [{ questionId: 'knowledge-check', answerIndex: 1 }],
    });
    assert.equal(passed.courseCompleted, true, 'Passing the final lesson completes the course.');
    assert.equal(passed.progressPercent, 100);

    const overview = await academy.overview(learner);
    assert.equal(overview.certificates.length, 1, 'A completed course issues one learner certificate.');
    const verified = await academy.verifyCertificate(overview.certificates[0].certificateCode);
    assert.equal(verified.status, 'valid');
    assert.equal(verified.courseTitle, 'Academy service smoke course');
    assert.equal(Object.hasOwn(verified, 'userId'), false, 'Public certificate verification does not expose learner identity.');

    const sourceId = '00000000-0000-4000-8000-000000000001';
    const sourceEntry = {
      id: sourceId, source: 'smoke', title: 'Research smoke source', link: 'https://example.invalid/source',
      publishedAt: null, excerpt: 'A bounded source excerpt used to verify research lifecycle events.',
    };
    const seed = await servicePool.connect();
    try {
      await seed.query('BEGIN');
      await seed.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [researcherId, tenantA]);
      await seed.query(
        `INSERT INTO research_feed_items (tenant_id, user_id, item_id, source, title, link, excerpt) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [tenantA, researcherId, sourceId, sourceEntry.source, sourceEntry.title, sourceEntry.link, sourceEntry.excerpt],
      );
      await seed.query('COMMIT');
    } finally { seed.release(); }
    let failResearch = false;
    const modelGateway = { generate: async () => {
      if (failResearch) throw new Error('Expected smoke provider failure.');
      return { output: 'A cited research summary.' };
    } };
    const research = new ResearchService(modelGateway, tenantDatabase, domainEvents);
    const researchRequest = { modelId: randomUUID(), format: 'summary', title: 'Research smoke', sourceItemIds: sourceId };
    const artifact = await research.generate(researcher, researchRequest);
    assert.equal(artifact.content, 'A cited research summary.');
    failResearch = true;
    await assert.rejects(research.generate(researcher, researchRequest), /Expected smoke provider failure/);

    const eventClient = await servicePool.connect();
    try {
      await eventClient.query('BEGIN');
      await eventClient.query("SELECT set_config('app.user_id', $1, true), set_config('app.tenant_id', $2, true)", [learnerId, tenantA]);
      const events = await eventClient.query(
        `SELECT aggregate_type AS "aggregateType", event_type AS "eventType", payload
         FROM vaxi_domain_events WHERE tenant_id = $1`, [tenantA],
      );
      const eventNames = new Set(events.rows.map((event) => `${event.aggregateType}:${event.eventType}`));
      for (const name of [
        'course:course.created', 'course:course.published', 'learning_path:learning_path.created',
        'learning_path:learning_path.published', 'learning_path:learning_path.enrolled', 'course:course.enrolled',
        'course_project:course_project.submitted', 'course_project:course_project.reviewed',
        'course:course.assessment_failed', 'course:course.assessment_passed', 'course:course.completed',
        'research_run:research_run.started', 'research_run:research_run.completed', 'research_run:research_run.failed',
      ]) assert.ok(eventNames.has(name), `The Academy and research event stream contains ${name}.`);
      assert.equal(events.rows.some((event) => JSON.stringify(event.payload).includes('compare each important generated claim')), false,
        'The domain stream excludes learner project content.');
      const activity = await eventClient.query(
        `SELECT summary FROM vaxi_workspace_activity_projection
         WHERE tenant_id = $1 AND event_type IN ('course.completed','research_run.completed')`, [tenantA],
      );
      assert.equal(activity.rows.some((event) => event.summary === 'Learner completed a course'), true,
        'The CQRS activity view projects Academy completion.');
      assert.equal(activity.rows.some((event) => event.summary === 'Research generation completed'), true,
        'The CQRS activity view projects research completion.');
      await eventClient.query('COMMIT');
    } catch (error) {
      await eventClient.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      eventClient.release();
    }
  } finally {
    await servicePool.end();
  }

  process.stdout.write('VAXI Academy/research smoke passed: tenant isolation, authoring, enrollment, projects/review, assessment progress, certificates, privacy-safe domain events, and research run outcomes.\n');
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
