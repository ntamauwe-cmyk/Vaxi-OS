const test = require('node:test');
const assert = require('node:assert/strict');
const { ClamAvScannerService, scanTextPolicy } = require('../dist/knowledge/clamav-scanner.service.js');

const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

test('built-in scanner accepts ordinary knowledge text and names its own engine', () => {
  const result = scanTextPolicy(Buffer.from('# Policy\n\nEmployees must verify generated claims.\n{"a":1}', 'utf8'));
  assert.equal(result.clean, true);
  assert.equal(result.engine, 'vaxi-text-policy');
});

test('built-in scanner rejects the antivirus test string and executable or archive content', () => {
  for (const text of [eicar, `notes\n${eicar}\nmore`, 'MZ\u0090 This program cannot be run in DOS mode.', '#!/bin/sh\nrm -rf /', '%PDF-1.7 object', 'PK\u0003\u0004zip']) {
    assert.equal(scanTextPolicy(Buffer.from(text, 'utf8')).clean, false, text.slice(0, 20));
  }
});

test('scanner service uses the built-in policy when ClamAV is not configured and is always ready', async () => {
  const previous = process.env.CLAMAV_HOST;
  delete process.env.CLAMAV_HOST;
  try {
    const scanner = new ClamAvScannerService();
    await scanner.ping();
    assert.equal((await scanner.scan(Buffer.from('hello', 'utf8'))).engine, 'vaxi-text-policy');
    assert.equal((await scanner.scan(Buffer.from(eicar, 'utf8'))).clean, false);
  } finally {
    if (previous !== undefined) process.env.CLAMAV_HOST = previous;
  }
});

test('scanner service reports ClamAV as unavailable when a configured server cannot be reached', async () => {
  const previous = { host: process.env.CLAMAV_HOST, port: process.env.CLAMAV_PORT };
  process.env.CLAMAV_HOST = '127.0.0.1';
  process.env.CLAMAV_PORT = '9';
  try {
    await assert.rejects(() => new ClamAvScannerService().scan(Buffer.from('x')), /unavailable/);
  } finally {
    if (previous.host === undefined) delete process.env.CLAMAV_HOST; else process.env.CLAMAV_HOST = previous.host;
    if (previous.port === undefined) delete process.env.CLAMAV_PORT; else process.env.CLAMAV_PORT = previous.port;
  }
});
