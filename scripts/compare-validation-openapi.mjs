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
for (const key of Object.keys(a).sort()) {
  for (const field of ['requestBody', 'parameters', 'responses', 'security']) {
    if (JSON.stringify(normalize(a[key][field], before)) !== JSON.stringify(normalize(b[key][field], after))) {
      diffs.push({ operation: key, field });
    }
  }
}
console.log(JSON.stringify({ operations: Object.keys(a).length, documentedDifferences: diffs }, null, 2));
assert.equal(diffs.length, 0, 'OpenAPI differences require explicit review before consolidation');
