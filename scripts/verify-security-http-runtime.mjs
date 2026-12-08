// Real HTTP authentication on the isolated full-app smoke database only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const bcrypt = require('bcrypt');
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.DB_HOST, '127.0.0.1');
assert.equal(process.env.DB_NAME, 'ci_backend');
const db = new Client({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const base = 'http://127.0.0.1:' + (process.env.APP_EXTERNAL_PORT || '38005');
const origin = 'http://localhost:3000';
const id = randomUUID();
const email = 'fixture-' + id + '@example.com';
const password = 'Fixture-' + randomUUID();
const auth = '/api/v1/admin/auth';
const request = (path, options = {}) =>
  fetch(base + path, { ...options, redirect: 'manual', signal: AbortSignal.timeout(5000) });
const jar = new Map();
function absorb(response) {
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0];
    const at = pair.indexOf('=');
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
}
function headers(extra = {}) {
  return {
    origin, cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
    ...extra,
  };
}
async function expectStatus(response, status) {
  assert.equal(response.status, status, 'Unexpected HTTP status');
  return response;
}
await db.connect();
try {
  await db.query('INSERT INTO admins (id, first_name, last_name, user_name) VALUES ($1,$2,$3,$4)',
    [id, 'Security', 'Fixture', 'fixture_' + id.replaceAll('-', '')]);
  await db.query('INSERT INTO admin_local_auth (admin_id,email,password,verified) VALUES ($1,$2,$3,true)',
    [id, email, await bcrypt.hash(password, 4)]);

  for (const path of [
    '/api/v1/user/profile', '/api/v1/user/buyer/addresses',
    '/api/v1/user/buyer/orders', '/api/v1/user/buyer/wishlist',
    '/api/v1/user/buyer/reviews', '/api/v1/user/seller/plants',
    '/api/v1/user/seller/orders', '/api/v1/user/seller/subscription',
    '/api/v1/media', '/api/v1/admin/reviews', '/api/v1/admin/auth/check',
  ]) {
    await expectStatus(await request(path), 401);
  }

  // Discover the entire documented admin surface, including future additions.
  // Only the explicitly public entry points and refresh's separate contract
  // are exempt. Never send an authenticated mutation with a valid session.
  const swagger = await expectStatus(await request('/swagger-json'), 200);
  const document = await swagger.json();
  const exempt = new Set([
    'POST ' + auth + '/login',
    'POST ' + auth + '/register',
    'POST ' + auth + '/register/request-otp',
    'POST ' + auth + '/refresh',
  ]);
  const methods = new Set(['get', 'post', 'put', 'patch', 'delete']);
  const operations = [];
  for (const [path, item] of Object.entries(document.paths)) {
    if (!path.startsWith('/api/v1/admin/')) continue;
    for (const [method, operation] of Object.entries(item)) {
      if (!methods.has(method)) continue;
      const key = method.toUpperCase() + ' ' + path;
      if (exempt.has(key)) continue;
      assert.ok(
        operation.security?.some(entry => Object.hasOwn(entry, 'adminAccessCookie')),
        key + ' must document admin access authentication',
      );
      operations.push({
        key,
        path: path.replace(/\{[^}]+\}/g, '00000000-0000-4000-8000-000000000001'),
        method: method.toUpperCase(),
      });
    }
  }
  assert.ok(operations.length >= 30, 'Admin surface discovery must not be empty or partial');
  const fixtureXsrf = 'admin-matrix-fixture';
  for (const { key, path, method } of operations) {
    const unsafe = method !== 'GET';
    const anonymous = await request(path, { method, headers: { origin } });
    assert.equal(anonymous.status, unsafe ? 403 : 401, key + ' anonymous');
    await anonymous.arrayBuffer();
    if (unsafe) {
      const noCredentials = await request(path, {
        method,
        headers: { origin, cookie: 'xsrf-token=' + fixtureXsrf, 'x-xsrf-token': fixtureXsrf },
      });
      assert.equal(noCredentials.status, 401, key + ' CSRF alone cannot authorize');
      await noCredentials.arrayBuffer();
    }
  }
  console.log('Anonymous and CSRF-only authorization matrix: ' + operations.length + ' documented admin operations');

  const login = await request(auth + '/login', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(login.status, 201, 'Admin fixture login must succeed');
  const loginBody = await login.json();
  assert.equal(loginBody.data.admin.id, id);
  assert.equal(Object.hasOwn(loginBody.data, 'tokens'), false);
  assert.equal(Object.hasOwn(loginBody.data.admin, 'password'), false);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  for (const name of ['adminAccessToken', 'adminRefreshToken']) {
    const cookie = login.headers.getSetCookie().find(value => value.startsWith(name + '='));
    assert.ok(cookie && /HttpOnly/i.test(cookie));
  }
  absorb(login);
  const initialAccess = jar.get('adminAccessToken');
  const initialRefresh = jar.get('adminRefreshToken');
  assert.ok(initialAccess && initialRefresh && jar.get('xsrf-token'));

  const checked = await expectStatus(await request(auth + '/check', { headers: headers() }), 200);
  assert.equal((await checked.json()).data.id, id);
  await expectStatus(await request(auth + '/check', {
    headers: { cookie: 'adminAccessToken=' + initialRefresh },
  }), 401);
  await expectStatus(await request(auth + '/refresh', {
    method: 'POST', headers: headers(),
  }), 403);
  const refreshed = await request(auth + '/refresh', {
    method: 'POST', headers: headers({ 'x-xsrf-token': jar.get('xsrf-token') }),
  });
  assert.equal(refreshed.status, 201, 'Admin fixture refresh must succeed');
  const refreshBody = await refreshed.json();
  assert.equal(refreshBody.data.admin.id, id);
  assert.equal(Object.hasOwn(refreshBody.data, 'tokens'), false);
  absorb(refreshed);
  const revokedCookies = headers({ 'x-xsrf-token': jar.get('xsrf-token') });
  const logout = await request(auth + '/logout', {
    method: 'POST', headers: revokedCookies,
  });
  assert.equal(logout.status, 201, 'Admin fixture logout must succeed');
  await expectStatus(await request(auth + '/check', { headers: revokedCookies }), 401);
  await expectStatus(await request(auth + '/refresh', {
    method: 'POST', headers: revokedCookies,
  }), 401);

  for (const { key, path, method } of operations) {
    const response = await request(path, { method, headers: revokedCookies });
    assert.equal(response.status, 401, key + ' revoked session');
    await response.arrayBuffer();
  }
  console.log('Revoked-session authorization matrix: ' + operations.length + ' documented admin operations');

  // Validation failures also consume quota. No real login or external request.
  const limitedEmail = 'rate-' + id + '@example.com';
  for (let attempt = 0; attempt < 5; attempt++) {
    await expectStatus(await request(auth + '/login', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.' + (attempt + 1) },
      body: JSON.stringify({ email: limitedEmail }),
    }), 400);
  }
  const limited = await expectStatus(await request(auth + '/login', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ email: limitedEmail }),
  }), 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  console.log('Security HTTP regression: protected routes, cookie-only login, token purpose, CSRF, refresh, revocation and rate limiting verified.');
} finally {
  // CI database is disposable, but the fixture must not remain active.
  await db.query('DELETE FROM admin_local_auth WHERE admin_id = $1', [id]);
  await db.end();
}
