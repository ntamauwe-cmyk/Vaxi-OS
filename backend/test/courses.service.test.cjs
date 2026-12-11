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

