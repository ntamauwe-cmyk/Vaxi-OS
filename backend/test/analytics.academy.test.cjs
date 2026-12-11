const test = require('node:test');
const assert = require('node:assert/strict');
const { AnalyticsService } = require('../dist/analytics/analytics.service.js');

test('workspace analytics counts Academy paths, assessments, project submissions, and completions', async () => {
  const statements = [];
  const database = {
    withTenant: async (_principal, _tenantId, operation) => operation({
      query: async (sql) => { statements.push(sql); return { rows: [{}] }; },
    }),
  };
  const analytics = new AnalyticsService(database);
  await analytics.usage({ userId: 'learner-1', tenantId: 'tenant-1', tenantRole: 'admin' });
  const auditQuery = statements.find((sql) => sql.includes('learning.assessment_submitted'));
  const progressQuery = statements.find((sql) => sql.includes('FROM learning_enrollments'));
  assert.match(auditQuery, /learning\.path_enrolled/);
  assert.match(auditQuery, /learning\.project_submitted/);
  assert.match(progressQuery, /status = 'completed'/);
});

