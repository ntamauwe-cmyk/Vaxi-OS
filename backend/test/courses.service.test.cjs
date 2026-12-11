const test = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, NotFoundException } = require('@nestjs/common');
const { CoursesService } = require('../dist/courses/courses.service.js');

test('Academy write actions reject workspace viewers', () => {
  const service = new CoursesService(null, null);
  const viewer = { userId: 'user-1', tenantId: 'tenant-1', tenantRole: 'viewer' };
  assert.throws(() => service.assertLearner(viewer), ForbiddenException);
  assert.throws(() => service.enroll(viewer, 'ai-foundations'), ForbiddenException);
  assert.throws(() => service.submitProject(viewer, 'ai-foundations', 'lesson-1', { submissionMarkdown: 'a project response that is long enough' }), ForbiddenException);
});

test('Academy learning roles can enroll and submit assessments', () => {
  const service = new CoursesService(null, null);
  for (const tenantRole of ['learner', 'researcher', 'developer', 'admin', 'owner']) {
    assert.doesNotThrow(() => service.assertLearner({ userId: 'user-1', tenantId: 'tenant-1', tenantRole }));
  }
});

test('only researchers and workspace administrators can review Academy projects', async () => {
  const service = new CoursesService(null, null);
  const reviewer = { userId: 'reviewer-1', tenantId: 'tenant-1', tenantRole: 'researcher' };
  const viewer = { userId: 'viewer-1', tenantId: 'tenant-1', tenantRole: 'viewer' };
  assert.doesNotThrow(() => service.assertProjectReviewer(reviewer));
  assert.throws(() => service.assertProjectReviewer(viewer), ForbiddenException);
  await assert.rejects(service.projectSubmissions(viewer), ForbiddenException);
});

test('learner course progress returns their saved project draft and reviewer feedback', async () => {
  const statements = [];
  const rows = [
    [{ id: 'course-1', slug: 'ai-foundations', title: 'AI Foundations' }],
    [{ id: 'lesson-1', title: 'Lesson 1', assessment: [] }],
    [{ status: 'enrolled', progressPercent: 25 }],
    [{ lessonId: 'lesson-1', submissionMarkdown: 'My saved project draft', status: 'returned', reviewerFeedback: 'Add evidence.' }],
  ];
  const database = { withTenant: async (_principal, tenantId, operation) => {
    assert.equal(tenantId, 'tenant-1');
    let queryIndex = 0;
    return operation({ query: async (sql) => { statements.push(sql); return { rows: rows[queryIndex++] }; } });
  } };
  const service = new CoursesService(database, null);
  const course = await service.get({ userId: 'learner-1', tenantId: 'tenant-1', tenantRole: 'learner' }, 'ai-foundations');
  assert.match(statements[3], /submission_markdown AS "submissionMarkdown"/);
  assert.equal(course.lessons[0].projectSubmission.submissionMarkdown, 'My saved project draft');
  assert.equal(course.lessons[0].projectSubmission.reviewerFeedback, 'Add evidence.');
});

test('certificate verification rejects malformed codes before querying storage', async () => {
  const service = new CoursesService(null, null);
  await assert.rejects(service.verifyCertificate('unknown'), NotFoundException);
});

test('certificate verification calls the redacted verification function', async () => {
  let statement = '';
  const pool = { query: async (sql) => { statement = sql; return { rows: [{ courseTitle: 'AI Foundations', level: 'beginner', certificateCode: 'VAXI-0123456789ABCDEF01234567' }] }; } };
  const service = new CoursesService(null, pool);
  const result = await service.verifyCertificate('VAXI-0123456789ABCDEF01234567');
  assert.match(statement, /vaxi_verify_academy_certificate/);
  assert.equal(result.status, 'valid');
  assert.equal(Object.hasOwn(result, 'userId'), false);
  assert.equal(Object.hasOwn(result, 'tenantId'), false);
});

