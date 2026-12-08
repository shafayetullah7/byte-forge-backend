import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const require = createRequire(import.meta.url);

export async function verifyOidcStatusContract() {
  const { OidcJwksClientService } = require('../dist/libs/auth/oidc-jwks-client.service');
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const wrongKey = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'contract-key', alg: 'RS256', use: 'sig' };
  const issuer = 'https://issuer.example.invalid';
  const audience = 'https://marketplace.example.invalid';
  const statusRequests = [];
  let status = 204;
  let redirectedRequests = 0;
  const server = createServer((req, res) => {
    if (req.url === '/jwks' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ keys: [jwk] }));
    }
    if (req.url === '/api/v1/oauth/token/status' && req.method === 'POST') {
      statusRequests.push(req.headers.authorization);
      res.writeHead(status, { 'Cache-Control': 'no-store', ...(status === 302 ? { Location: '/unexpected' } : {}) });
      return res.end();
    }
    if (req.url === '/unexpected') redirectedRequests++;
    res.writeHead(404);
    res.end();
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const internalIssuer = 'http://127.0.0.1:' + server.address().port;
    const config = {
      oidcIssuer: issuer, oidcInternalIssuer: internalIssuer, oidcDefaultResource: audience,
      oidcClientId: 'byte-forge-web', oidcHttpTimeoutMs: 3000, oidcRequireOnlineTokenStatus: true,
    };
    const service = new OidcJwksClientService(config);
    const sign = ({ key = privateKey, aud = audience, expires = '5m' } = {}) =>
      new SignJWT({ email: 'fixture@example.invalid', email_verified: true, aponika_grant_id: 'fixture-grant', aponika_generation: 1 })
        .setProtectedHeader({ alg: 'RS256', kid: 'contract-key' })
        .setIssuer(issuer).setAudience(aud).setSubject('fixture-user').setExpirationTime(expires).sign(key);
    const token = await sign();
    const result = await service.verifyAccessToken(token);
    assert.equal(result.payload.sub, 'fixture-user');
    await service.verifyAccessToken(token);
    assert.deepEqual(statusRequests, ['Bearer ' + token, 'Bearer ' + token], 'Do not cache positive status');
    for (const bad of [await sign({ key: wrongKey.privateKey }), await sign({ aud: 'wrong-audience' }), await sign({ expires: 1 })]) {
      await assert.rejects(service.verifyAccessToken(bad), { status: 401 });
    }
    assert.equal(statusRequests.length, 2, 'Invalid tokens must not reach the status endpoint');
    status = 401;
    await assert.rejects(service.verifyAccessToken(token), { status: 401 });
    for (status of [200, 429, 503, 302]) {
      await assert.rejects(service.verifyAccessToken(token), { status: 503 });
    }
    assert.equal(redirectedRequests, 0, 'Do not forward bearer credentials via redirects');
    const offline = new OidcJwksClientService({ ...config, oidcRequireOnlineTokenStatus: false });
    const before = statusRequests.length;
    await offline.verifyAccessToken(token);
    assert.equal(statusRequests.length, before, 'Compatibility mode checks signatures without status HTTP calls');
    console.log('OIDC consumer HTTP contract passed (real RSA signatures, loopback JWKS, bearer status, fail-closed responses).');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
