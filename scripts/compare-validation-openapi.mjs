// Compare documented operations and report request-schema differences.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const [before, after] = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path, 'utf8')));
const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'];
const operations = (doc) => Object.fromEntries(Object.entries(doc.paths).flatMap(([path, item]) =>
  methods.filter((method) => item[method]).map((method) => [method.toUpperCase() + ' ' + path, item[method]])));
function normalize(value, doc, seen = new Set()) {
  if (Array.isArray(value)) return value.map((item) => normalize(item, doc, seen));
  if (!value || typeof value !== 'object') return value;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/') && !seen.has(value.$ref)) {
    const ref = value.$ref.slice(2).split('/').reduce((current, key) => current?.[key], doc);
    if (ref) return normalize(ref, doc, new Set([...seen, value.$ref]));
  }
  return Object.fromEntries(Object.keys(value).sort().filter((key) => !['title', '$id', '$schema'].includes(key))
    .map((key) => [key, normalize(value[key], doc, seen)]));
}
const a = operations(before), b = operations(after);
assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), 'HTTP routes changed');
const diffs = [];
const detail = [];
function differences(a, b, path, output) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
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
for (const key of Object.keys(a).sort()) {
  for (const field of ['requestBody', 'parameters', 'responses', 'security']) {
    if (JSON.stringify(normalize(a[key][field], before)) !== JSON.stringify(normalize(b[key][field], after))) {
      diffs.push({ operation: key, field });
      const changes = [];
      differences(normalize(a[key][field], before), normalize(b[key][field], after), field, changes);
      detail.push({ operation: key, changes });
    }
  }
}
console.log(JSON.stringify({ operations: Object.keys(a).length, documentedDifferences: diffs }, null, 2));
console.log('BEGIN_OPENAPI_FIELD_DIFFS');
console.log(JSON.stringify(detail, null, 2));
console.log('END_OPENAPI_FIELD_DIFFS');
assert.equal(diffs.length, 0, 'OpenAPI differences require explicit review before consolidation');
