const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');

test('Entra organizational tokens require matching tenant, key issuer, audience and delegated scope', async () => {
  const { generateKeyPair, exportJWK, SignJWT } = await import('jose');
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'test', alg: 'RS256', use: 'sig',
    issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0' };
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const old = { ...process.env };
  try {
    const tid = 'e56b6016-f85d-4298-8391-a62139f75798';
    const issuer = 'https://login.microsoftonline.com/' + tid + '/v2.0';
    process.env.NODE_ENV = 'test';
    process.env.OIDC_ISSUER = 'https://login.microsoftonline.com/organizations/v2.0';
    process.env.OIDC_AUDIENCE = 'vaxi-api-test';
    process.env.OIDC_JWKS_URL = 'http://127.0.0.1:' + server.address().port + '/keys';
    const { OidcTokenVerifier } = require('../dist/auth/oidc-token-verifier.service.js');
    const verifier = new OidcTokenVerifier();
    const sign = (claims = {}, aud = 'vaxi-api-test') => new SignJWT({
      tid, ver: '2.0', scp: 'access_as_user', ...claims
    }).setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer(claims.iss || issuer)
      .setAudience(aud).setSubject('user-123').setIssuedAt().setExpirationTime('1h').sign(privateKey);
    assert.equal((await verifier.verify(await sign())).issuer, issuer);
    await assert.rejects(verifier.verify(await sign({ tid: 'invalid' })));
    await assert.rejects(verifier.verify(await sign({ iss: 'https://attacker.example' })));
    await assert.rejects(verifier.verify(await sign({ scp: 'other' })));
    await assert.rejects(verifier.verify(await sign({}, 'wrong-audience')));
    await assert.rejects(verifier.verify(await sign({ tid: '9188040d-6c67-4c5b-b112-36a304b66dad', iss: 'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0' })));
  } finally {
    for (const key of ['NODE_ENV', 'OIDC_ISSUER', 'OIDC_AUDIENCE', 'OIDC_JWKS_URL']) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
    }
    await new Promise(resolve => server.close(resolve));
  }
});
