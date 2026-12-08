import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./compare-openapi-contract.mjs', import.meta.url));
const document = (schema = {}) => ({
  paths: {
    '/items': {
      get: { responses: { 200: { content: { 'application/json': { schema } } } } },
    },
  },
});

function compare(before, after) {
  const dir = mkdtempSync(join(tmpdir(), 'openapi-comparison-'));
  try {
    const paths = ['before.json', 'after.json', 'report.json'].map(name => join(dir, name));
    writeFileSync(paths[0], JSON.stringify(before));
    writeFileSync(paths[1], JSON.stringify(after));
    const result = spawnSync(process.execPath, [script, ...paths], { encoding: 'utf8' });
    assert.ifError(result.error);
    return {
      status: result.status,
      stderr: result.stderr,
      report: result.status === 0 ? JSON.parse(readFileSync(paths[2], 'utf8')) : undefined,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('keeps actual schema property names that overlap documentation keywords', () => {
  for (const name of ['description', 'title', 'examples', 'tags', 'properties']) {
    const before = document({ properties: { [name]: { type: 'string' } } });
    const after = document({ properties: { [name]: { type: 'number' } } });
    const result = compare(before, after);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.report.changed, [{ operation: 'GET /items', fields: ['responses'] }]);
  }
});

test('ignores annotation-only changes, including within actual properties', () => {
  const before = document({ properties: { description: { type: 'string', description: 'Before' } } });
  const after = document({ properties: { description: { type: 'string', description: 'After' } } });
  const result = compare(before, after);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.changed, []);
});

test('rejects unresolved candidate refs even outside matching operations', () => {
  const before = document();
  const after = document();
  after.paths['/new'] = { get: { responses: { 200: { $ref: '#/components/responses/Missing' } } } };
  const added = compare(before, after);
  assert.notEqual(added.status, 0);
  assert.match(added.stderr, /Unresolved candidate reference/);

  delete after.paths['/new'];
  after.components = { schemas: { Unused: { $ref: '#/components/schemas/Missing' } } };
  const unused = compare(before, after);
  assert.notEqual(unused.status, 0);
  assert.match(unused.stderr, /Unresolved candidate reference/);
});

test('accepts recursive schemas and escaped JSON pointer keys', () => {
  const candidate = document({ $ref: '#/components/schemas/A~1B~0C' });
  candidate.components = { schemas: { 'A/B~C': { properties: { self: { $ref: '#/components/schemas/A~1B~0C' } } } } };
  const result = compare(candidate, candidate);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.changed, []);
});

test('reports historical unresolved references and rejects removed operations', () => {
  const result = compare(document({ $ref: '#/$defs/Missing' }), document({ type: 'string' }));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.unresolvedBaselineRefs, ['#/$defs/Missing']);
  assert.notEqual(compare(document(), { paths: {} }).status, 0);
});

test('groups structural differences for review without declaring compatibility', () => {
  const before = document({ type: 'string' });
  const after = document({ type: 'number' });
  after.paths['/items'].get.security = [{ cookie: [] }];
  const result = compare(before, after);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.fieldCounts, { parameters: 0, requestBody: 0, responses: 1, security: 1 });
  assert.deepEqual(result.report.reviewGroups.responseContract, ['GET /items']);
  assert.deepEqual(result.report.reviewGroups.securityOnly, []);
  assert.deepEqual(result.report.reviewGroups.requestContract, []);
});

test('retains exact schema field changes, including required arrays and constraints', () => {
  const before = document({ properties: { amount: { type: 'number', maximum: 100 } } });
  const after = document({ properties: { amount: { type: 'number', maximum: 50 } }, required: ['amount'] });
  const result = compare(before, after);
  assert.equal(result.status, 0, result.stderr);
  const deltas = result.report.operationDetails[0].deltas;
  assert.ok(deltas.some(delta => delta.path.endsWith('/amount/maximum') && delta.before === 100 && delta.after === 50));
  assert.ok(deltas.some(delta => delta.path.endsWith('/required') && delta.change === 'added'));
});
test('reviews query parameters by name, not incidental array positions', () => {
  const before = document();
  const after = document();
  before.paths['/items'].get.parameters = [{ in: 'query', name: 'limit', schema: { maximum: 100 } }, { in: 'query', name: 'page' }];
  after.paths['/items'].get.parameters = [{ in: 'query', name: 'page' }, { in: 'query', name: 'limit', schema: { maximum: 50 } }];
  const result = compare(before, after);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.operationDetails[0].deltas, [{
    field: 'parameters', path: '/by-name/query:limit/schema/maximum',
    kind: 'request-constraint', change: 'modified', before: 100, after: 50,
  }]);
});

test('retains security scheme changes independently of operation requirements', () => {
  const before = document();
  const after = document();
  before.components = { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'old' } } };
  after.components = { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'new' } } };
  const result = compare(before, after);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.changed, []);
  assert.deepEqual(result.report.securitySchemeChanges, [{
    field: 'security', path: '/session/name', kind: 'security-metadata', change: 'modified', before: 'old', after: 'new',
  }]);
});
