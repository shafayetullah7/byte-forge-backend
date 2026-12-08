// Exercise the real compiled application with a disposable CI environment.
// No migrations, authenticated DB operations or live external API calls.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const base = 'http://127.0.0.1:' + (process.env.APP_EXTERNAL_PORT || '38005');
const origin = 'http://localhost:3000';
const request = (path, options = {}) =>
  fetch(base + path, { redirect: 'manual', ...options, signal: AbortSignal.timeout(5000) });

let health;
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    health = await request('/health', { headers: { origin } });
    if (health.ok) break;
  } catch {
    // Startup may still be in progress.
  }
  await sleep(1000);
}
assert.equal(health?.status, 200, 'full application must start and serve health');
assert.deepEqual(await health.json(), { status: 'ok' });
assert.equal(health.headers.get('access-control-allow-origin'), origin);
assert.equal(health.headers.get('access-control-allow-credentials'), 'true');
assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
assert.equal(health.headers.get('x-frame-options'), 'DENY');
assert.equal(health.headers.get('referrer-policy'), 'no-referrer');
assert.equal(health.headers.get('x-powered-by'), null);
const disallowed = await request('/health', { headers: { origin: 'https://other.example.com' } });
assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
const invalidOriginLogin = await request('/api/v1/admin/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://other.example.com' },
  body: '{}',
});
assert.equal(invalidOriginLogin.status, 403);
assert.equal(invalidOriginLogin.headers.get('cache-control'), 'no-store');
const unprotectedRefresh = await request('/api/v1/admin/auth/refresh', {
  method: 'POST',
  headers: { origin },
});
assert.equal(unprotectedRefresh.status, 403);
const cookieMutation = await request('/api/v1/user/buyer/addresses', {
  method: 'POST',
  headers: { origin, cookie: 'bfAccessToken=not-a-real-token', 'content-type': 'application/json' },
  body: '{}',
});
assert.equal(cookieMutation.status, 403);
assert.equal(cookieMutation.headers.get('cache-control'), 'no-store');

const missing = await request('/api/v1/health');
assert.equal(missing.status, 404);
const unauthorized = await request('/api/v1/user/auth/oidc-check');
assert.equal(unauthorized.status, 401);
const unauthorizedBody = await unauthorized.json();
assert.equal(unauthorizedBody.success, false);
assert.equal(unauthorizedBody.statusCode, 401);

for (const path of ['/api/v1/admin/users', '/api/v1/admin/users/00000000-0000-4000-8000-000000000001', '/api/v1/admin/users/00000000-0000-4000-8000-000000000001/orders']) {
  assert.equal((await request(path)).status, 401, 'preserve protected route ' + path);
}

const invalid = await request('/api/v1/admin/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin },
  body: '{}',
});
assert.equal(invalid.status, 400);
const invalidBody = await invalid.json();
assert.equal(invalidBody.success, false);
assert.equal(invalidBody.statusCode, 400);
assert.equal(invalidBody.error?.code, 'VALIDATION_ERROR');
assert.ok(Array.isArray(invalidBody.error?.validationErrors));
for (const field of ['email', 'password']) {
  const issue = invalidBody.error.validationErrors.find((entry) => entry.field === field);
  assert.equal(issue?.code, 'invalid_type', 'preserve Zod issue code for ' + field);
  assert.equal(typeof issue?.message, 'string');
}
const cookies = invalid.headers.getSetCookie();
assert.ok(cookies.some((cookie) => cookie.startsWith('guestToken=') && /HttpOnly/i.test(cookie)));
assert.ok(cookies.some((cookie) => cookie.startsWith('bf-xsrf-token=') && !/HttpOnly/i.test(cookie)));

const swagger = await request('/swagger-json');
assert.equal(swagger.status, 200);
const document = await swagger.json();
assert.ok(document.openapi);
assert.equal(document.servers?.[0]?.url, '/', 'OpenAPI server must not duplicate the API path prefix');
assert.equal(document.components?.securitySchemes?.['JWT-auth']?.scheme, 'bearer');
assert.equal(document.components.securitySchemes.adminAccessCookie.name, 'adminAccessToken');
assert.equal(document.components.securitySchemes.adminAccessCookie.in, 'cookie');
assert.equal(document.components.securitySchemes.adminRefreshCookie.name, 'adminRefreshToken');
for (const path of ['/api/v1/admin/users', '/api/v1/admin/auth/check', '/api/v1/admin/products']) {
  const security = document.paths[path].get.security;
  assert.ok(security.some(entry => Object.hasOwn(entry, 'adminAccessCookie')));
  assert.ok(security.some(entry => Object.hasOwn(entry, 'adminRefreshCookie')));
  assert.ok(!security.some(entry => Object.hasOwn(entry, 'JWT-auth')));
}
const refresh = document.paths['/api/v1/admin/auth/refresh'].post;
assert.deepEqual(refresh.security, [{ adminRefreshCookie: [] }]);
assert.ok(refresh.parameters.some(p => p.in === 'header' && p.name === 'x-xsrf-token' && p.required));
assert.ok(!document.paths['/api/v1/admin/auth/login'].post.security?.length);
assert.equal(document.components.securitySchemes.userAccessCookie.name, 'bfAccessToken');
assert.equal(document.components.securitySchemes.userRefreshCookie.name, 'bfRefreshToken');
assert.equal(document.components.securitySchemes.guestCookie.name, 'guestToken');
function assertUserSecurity(operation) {
  assert.ok(operation.security.some(entry => Object.hasOwn(entry, 'JWT-auth')));
  assert.ok(operation.security.some(entry => Object.hasOwn(entry, 'userAccessCookie')));
  assert.ok(!operation.security.some(entry => Object.keys(entry).length === 0));
}
for (const path of ['/api/v1/user/profile', '/api/v1/user/auth/oidc-check', '/api/v1/user/seller/plants', '/api/v1/user/buyer/reviews']) {
  assertUserSecurity(document.paths[path].get);
}
for (const path of ['/api/v1/user/buyer/checkout/place-order', '/api/v1/user/buyer/checkout/price-breakdown']) {
  assertUserSecurity(document.paths[path].post);
}
// Checkout POST handlers return Nest's default 201 with a success envelope.
for (const [route, field, required] of [
  ['price-breakdown', 'breakdown', ['subtotal', 'shipping', 'tax', 'total', 'shopBreakdowns']],
  ['place-order', 'orderGroup', ['orderGroupId', 'orderNumbers', 'totalAmount', 'orders']],
]) {
  const op = document.paths['/api/v1/user/buyer/checkout/' + route].post;
  const schema = op.responses['201']?.content?.['application/json']?.schema;
  assert.ok(schema, route + ' must document actual created response');
  for (const key of ['success', 'message', 'timestamp', 'data']) {
    assert.ok(schema.required.includes(key), route + ' envelope ' + key);
  }
  const payload = schema.properties.data.properties[field];
  assert.deepEqual([...payload.required].sort(), [...required].sort());
  if (field === 'orderGroup') {
    assert.deepEqual([...payload.properties.orders.items.required].sort(),
      ['orderId', 'orderNumber', 'shopId', 'shopName', 'total', 'itemCount'].sort());
    assert.equal(payload.properties.orderNumbers.items.type, 'string');
  }
}
// Verify token-free authentication envelopes and actual response statuses.
for (const [path, method, status, keys] of [
  ['admin/auth/login', 'post', 201, ['admin']],
  ['admin/auth/refresh', 'post', 201, ['admin']],
  ['admin/auth/check', 'get', 200, ['id', 'firstName', 'lastName', 'userName', 'avatar']],
  ['admin/auth/register/request-otp', 'post', 201, ['expiresAt']],
  ['user/auth/oidc-check', 'get', 200, ['id', 'firstName', 'lastName', 'userName', 'email', 'emailVerified', 'createdAt', 'updatedAt']],
]) {
  const schema = document.paths['/api/v1/' + path][method].responses[String(status)]?.content?.['application/json']?.schema;
  assert.ok(schema, path + ' success response');
  assert.deepEqual([...schema.properties.data.required].sort(), [...keys].sort());
  assert.ok(schema.required.includes('data'));
}
const cartGet = document.paths['/api/v1/user/buyer/cart'].get;
assert.ok(cartGet.security.some(entry => Object.keys(entry).length === 0));
assert.ok(cartGet.security.some(entry => Object.hasOwn(entry, 'guestCookie')));
const cartPost = document.paths['/api/v1/user/buyer/cart/items'].post;
assert.ok(cartPost.parameters.some(p => p.in === 'header' && p.name === 'x-xsrf-token'));
assert.deepEqual(document.paths['/api/v1/user/auth/oidc/refresh'].post.security, [{ userRefreshCookie: [] }]);
for (const path of ['/api/v1/tree-categories', '/api/v1/tags', '/api/v1/campaigns/feed', '/api/v1/locations/divisions', '/api/v1/payment-methods', '/api/v1/shops', '/api/v1/shops/{slug}/reviews']) {
  assert.ok(!document.paths[path].get.security?.length, 'public route must not require credentials: ' + path);
}

// All admin-authenticated mutations document the required CSRF header.
// Existing controller-specific response declarations are preserved.
let adminMutations = 0;
for (const item of Object.values(document.paths)) {
  for (const method of ['post', 'put', 'patch', 'delete']) {
    const op = item[method];
    if (!op?.security?.some(entry => 'adminAccessCookie' in entry || 'adminRefreshCookie' in entry)) continue;
    adminMutations++;
    assert.ok(op.parameters.some(p => p.in === 'header' && p.name === 'x-xsrf-token' && p.required));
    for (const status of ['401', '403', '503']) assert.ok(op.responses[status], 'Admin guard response ' + status);
  }
}
assert.ok(adminMutations > 20);
const pending = document.paths['/api/v1/admin/shops/pending-verifications'].get;
assert.ok(pending.parameters.some(p => p.name === 'limit' && p.schema?.default === 20));
const reject = document.paths['/api/v1/admin/shops/{id}/reject'].post;
assert.ok(reject.requestBody?.content?.['application/json']?.schema);
const plantUpdate = document.paths['/api/v1/user/seller/plants/{id}'].patch;
assert.ok(plantUpdate.requestBody?.content?.['application/json']?.schema?.anyOf?.length === 2);
// Validate every local OpenAPI reference; prevents regression of the pagination
// response component defect found during the NestJS validation migration.
function verifyLocalReferences(value) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    const target = value.$ref
      .slice(2)
      .split('/')
      .map((part) => decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~'))
      .reduce((current, part) => current?.[part], document);
    assert.ok(target !== undefined, 'Unresolved OpenAPI reference: ' + value.$ref);
  }
  for (const child of Object.values(value)) verifyLocalReferences(child);
}
verifyLocalReferences(document);
for (const [path, itemName] of [
  ['/api/v1/user/buyer/addresses', null],
  ['/api/v1/user/seller/products', 'ProductListItemResponseDto'],
  ['/api/v1/user/seller/plants', 'PlantListItemResponseDto'],
]) {
  const schema = document.paths?.[path]?.get?.responses?.['200']?.content?.['application/json']?.schema;
  assert.equal(schema?.type, 'object', 'paginated response must be an object: ' + path);
  for (const field of ['success', 'message', 'data', 'meta', 'timestamp']) {
    assert.ok(schema.required?.includes(field), 'required pagination field: ' + field);
  }
  assert.equal(schema.properties.data.type, 'array');
  if (itemName) {
    assert.equal(schema.properties.data.items.$ref, '#/components/schemas/' + itemName);
  } else {
    for (const field of ['id', 'type', 'districtId', 'divisionId', 'isDefault']) {
      assert.ok(schema.properties.data.items.required.includes(field));
    }
  }
  assert.deepEqual([...schema.properties.meta.required].sort(), ['limit', 'page', 'pages', 'total']);
  assert.equal(schema.properties.warnings.type, 'array');
  assert.equal(schema.required.includes('warnings'), false);
}

// Public payment and guest cart responses must match documented envelope keys.
for (const path of ['/api/v1/payment-methods', '/api/v1/user/buyer/cart/count', '/api/v1/user/buyer/cart']) {
  const schema = document.paths[path].get.responses['200'].content['application/json'].schema;
  const response = await request(path, { headers: { origin } });
  assert.equal(response.status, 200, path);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.deepEqual(Object.keys(body).filter(key => key !== 'warnings').sort(),
    schema.required.filter(key => key !== 'warnings').sort(), path + ' success envelope');
  if (path.endsWith('/count')) {
    assert.deepEqual(Object.keys(body.data).sort(), schema.properties.data.required.sort());
  }
  if (path === '/api/v1/payment-methods') {
    assert.ok(Array.isArray(body.data));
    for (const method of body.data) {
      assert.deepEqual(Object.keys(method).sort(), schema.properties.data.items.required.sort());
    }
  }
}
// Shared error decorators must document the same envelope as the HTTP filter.
let documentedErrors = 0;
for (const methods of Object.values(document.paths ?? {})) {
  for (const operation of Object.values(methods)) {
    for (const [status, response] of Object.entries(operation.responses ?? {})) {
      if (!/^[45]\d\d$/.test(status)) continue;
      const schema = response.content?.['application/json']?.schema;
      const example = schema?.example;
      if (!example || typeof example !== 'object') continue;
      assert.equal('errorCode' in example, false, 'obsolete flat error example');
      if (example.success !== false) continue;
      documentedErrors++;
      assert.equal(example.statusCode, Number(status));
      assert.equal(typeof example.message, 'string');
      assert.equal(typeof example.timestamp, 'string');
      assert.ok(example.error && typeof example.error === 'object');
      assert.ok(schema.properties?.error, 'document nested error schema');
      assert.ok(schema.required?.includes('statusCode'));
      if (example.error.code !== undefined) {
        assert.ok(schema.properties.error.properties.code.enum.includes(example.error.code));
      }
    }
  }
}
assert.ok(documentedErrors > 0, 'shared error documentation must be exercised');
const login = document.paths?.['/api/v1/admin/auth/login']?.post;
assert.ok(login);
const loginSchema = login.requestBody?.content?.['application/json']?.schema;
assert.ok(loginSchema, 'login must retain documented request body');
const resolvedLoginSchema = loginSchema.$ref
  ? document.components?.schemas?.[loginSchema.$ref.split('/').at(-1)]
  : loginSchema;
assert.ok(resolvedLoginSchema?.properties?.email, 'login email must remain documented');
assert.ok(resolvedLoginSchema?.properties?.password, 'login password must remain documented');
assert.ok(resolvedLoginSchema.required?.includes('email'));
assert.ok(resolvedLoginSchema.required?.includes('password'));
assert.ok(document.paths?.['/api/v1/user/auth/oidc-check']?.get);
assert.ok(document.paths?.['/api/v1/user/auth/oidc/logout']?.post, 'preserve federated logout POST');
assert.equal((await request('/api/v1/user/auth/oidc/logout', { method: 'POST', headers: { origin } })).status, 403, 'federated logout must retain CSRF protection');
for (const path of ['/api/v1/admin/users', '/api/v1/admin/users/{userId}', '/api/v1/admin/users/{userId}/orders']) {
  assert.ok(document.paths?.[path]?.get, 'preserve admin user route ' + path);
}
if (process.env.OPENAPI_SNAPSHOT_PATH) {
  writeFileSync(process.env.OPENAPI_SNAPSHOT_PATH, JSON.stringify(document, null, 2) + '\n');
}

console.log('Full application HTTP contract smoke passed: startup, health, versioning, CORS, guard, Zod error envelope, guest cookies and Swagger.');
