// Compare public operations after normalizing only reviewed OpenAPI differences.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const [before, after] = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path, 'utf8')));
const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'];
const operations = (doc) => Object.fromEntries(Object.entries(doc.paths).flatMap(([path, item]) =>
  methods.filter((method) => item[method]).map((method) => [method.toUpperCase() + ' ' + path, item[method]])));
const stable = (value) => {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
};
const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

function normalize(value, doc, defs, seen = new Set(), path = []) {
  if (Array.isArray(value)) return value.map((item, index) => normalize(item, doc, defs, seen, [...path, index]));
  if (!value || typeof value !== 'object') return value;
  defs = value['x-nestjs_zod-$defs'] ?? value.$defs ?? defs;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    const ref = value.$ref;
    const name = ref.split('/').at(-1);
    if (seen.has(ref)) return { $recursiveRef: name };
    const target = ref.startsWith('#/$defs/')
      ? defs?.[name]
      : ref.slice(2).split('/').reduce((current, key) => current?.[key], doc);
    assert.ok(target, 'Unresolved schema reference: ' + ref);
    return normalize(target, doc, defs, new Set([...seen, ref]), path);
  }
  let v = Object.fromEntries(Object.entries(value).filter(([key]) =>
    !['title', '$id', '$schema', '$defs'].includes(key) && !key.startsWith('x-nestjs_zod-')));
  if (v.type === '' && Array.isArray(value['x-nestjs_zod-type-array'])) {
    v.type = value['x-nestjs_zod-type-array'];
  }
  if (Array.isArray(v.type)) {
    const types = v.type;
    delete v.type;
    assert.ok(!v.anyOf, 'Unexpected type array combined with anyOf');
    v.anyOf = types.map((type) => ({ type }));
  }
  if (v.nullable === true && typeof v.type === 'string') {
    delete v.nullable;
    v = { anyOf: [v, { type: 'null' }] };
  }
  if (Object.hasOwn(v, 'const')) {
    assert.ok(!Object.hasOwn(v, 'enum'), 'Unexpected const combined with enum');
    v.enum = [v.const];
    delete v.const;
  }
  for (const [key, bound] of [['exclusiveMinimum', 'minimum'], ['exclusiveMaximum', 'maximum']]) {
    if (typeof v[key] === 'number') {
      assert.ok(!Object.hasOwn(v, bound), 'Unexpected competing numeric bounds');
      v[bound] = v[key];
      v[key] = true;
    }
  }
  // Swagger decorators construct a new example timestamp at startup.
  if (path.includes('example') && typeof v.timestamp === 'string' &&
      /^\d{4}-\d{2}-\d{2}T.*Z$/.test(v.timestamp)) v.timestamp = '<generated>';
  return Object.fromEntries(Object.entries(v).map(([key, item]) =>
    [key, normalize(item, doc, defs, seen, [...path, key])]));
}

const approvedIntegerQueries = new Map([
  ['GET /api/v1/admin/categories', ['page', 'limit']],
  ['GET /api/v1/admin/shops', ['page', 'limit']],
  ['GET /api/v1/admin/tag-groups', ['page', 'limit']],
  ['GET /api/v1/admin/tags', ['page', 'limit']],
  ['GET /api/v1/plants', ['page', 'limit']],
  ['GET /api/v1/user/seller/subscription/invoices', ['page', 'limit']],
  ['GET /api/v1/search/suggest', ['limit']],
]);
function reviewedBaseline(operation, field, value, candidate) {
  if (field === 'parameters' && Array.isArray(value)) {
    // The removed inventory ApiQuery decorator emitted identical duplicates.
    if (operation === 'GET /api/v1/user/seller/products/{id}/inventory/movements') {
      value = value.filter((entry, i, entries) => !entries.slice(0, i).some((prior) => same(entry, prior)));
    }
    for (const p of value) {
      const next = candidate?.find((q) => q.name === p.name && q.in === p.in);
      if (p.in === 'query' && approvedIntegerQueries.get(operation)?.includes(p.name) &&
          p.schema?.type === 'number' && next?.schema?.type === 'integer') {
        p.schema.type = 'integer';
      }
      if (operation === 'GET /api/v1/user/seller/plants' && p.in === 'query' &&
          p.name === 'tagIds' && p.schema?.type === 'string' && p.schema.items &&
          next?.schema?.type === 'array') {
        p.schema.type = 'array';
        if (p.description === 'Comma-separated tag UUIDs') {
          p.description = 'Tag UUID array (repeat tagIds query key; maximum 10)';
        }
      }
    }
  }
  if (field === 'requestBody' && ['POST /api/v1/admin/auth/register', 'POST /api/v1/admin/auth/register/request-otp'].includes(operation)) {
    const password = value?.content?.['application/json']?.schema?.properties?.password;
    const next = candidate?.content?.['application/json']?.schema?.properties?.password;
    // Native Swagger explicitly documents the string type already enforced by
    // the unchanged password schema; the patterns themselves must still match.
    if (password && next?.type === 'string' && Array.isArray(password.allOf) &&
        Array.isArray(next.allOf) && password.allOf.length === next.allOf.length &&
        password.allOf.every((entry, i) => entry.pattern && next.allOf[i]?.type === 'string')) {
      password.type = 'string';
      for (const entry of password.allOf) entry.type = 'string';
    }
  }
  return value;
}
function differences(a, b, path, output) {
  if (same(a, b)) return;
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) differences(a[key], b[key], path + '/' + key, output);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) differences(a[i], b[i], path + '/' + i, output);
    return;
  }
  output.push({ path, before: a, after: b });
}
const a = operations(before), b = operations(after);
assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), 'HTTP routes changed');
const diffs = [];
for (const key of Object.keys(a).sort()) {
  for (const field of ['requestBody', 'parameters', 'responses', 'security']) {
    const candidate = normalize(b[key][field], after, undefined, new Set(), [field]);
    const baseline = reviewedBaseline(key, field, normalize(a[key][field], before, undefined, new Set(), [field]), candidate);
    if (!same(baseline, candidate)) {
      const changes = [];
      differences(baseline, candidate, field, changes);
      diffs.push({ operation: key, changes });
    }
  }
}
console.log(JSON.stringify({ operations: Object.keys(a).length, unexpectedDifferences: diffs }, null, 2));
assert.equal(diffs.length, 0, 'Unexpected OpenAPI differences require review before consolidation');
