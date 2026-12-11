const test = require('node:test');
const assert = require('node:assert/strict');
const { HealthService } = require('../dist/health/health.service.js');

test('readiness reports every approved data service as unconfigured instead of claiming healthy', async () => {
  const health = new HealthService(null, null, null, null, null, null);
  const result = await health.inspectDependencies();

  assert.deepEqual(result.map((service) => service.status), [
    'not_configured', 'not_configured', 'not_configured', 'not_configured', 'not_configured', 'not_configured',
  ]);
});

test('readiness checks each configured dependency and reports failures without leaking error details', async () => {
  const secretError = new Error('private password and hostname must not be returned');
  const health = new HealthService(
    { query: async () => ({ rows: [{ '?column?': 1 }] }) },
    { ping: async () => 'PONG' },
    { cluster: { health: async () => ({ status: 'green' }) } },
    { getCollections: async () => ({ collections: [] }) },
    { getAccountInfo: async () => { throw secretError; } },
    null,
  );
  const result = await health.inspectDependencies();

  assert.deepEqual(result.map((service) => service.status), ['ok', 'ok', 'ok', 'ok', 'unavailable', 'not_configured']);
  assert.ok(!JSON.stringify(result).includes('private password'));
});
