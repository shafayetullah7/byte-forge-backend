// Compare actual generated OpenAPI documents. Documentation changes are
// reported separately from route removals; review them, do not assume parity.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const [baselineFile, candidateFile, reportFile] = process.argv.slice(2);
assert.ok(baselineFile && candidateFile && reportFile, 'Expected baseline, candidate and report paths');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const baseline = read(baselineFile);
const candidate = read(candidateFile);
const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']);
function operations(doc) {
  return new Map(Object.entries(doc.paths ?? {}).flatMap(([path, item]) =>
    Object.entries(item).filter(([method]) => methods.has(method))
      .map(([method, op]) => [method.toUpperCase() + ' ' + path, { ...op, parameters: [...(item.parameters ?? []), ...(op.parameters ?? [])] }])));
}
// Compare referenced components as well as inline schemas. Keep circular refs
// as stable markers, sort keys, ignore prose and nondeterministic examples.
const unresolvedBaseline = new Set();
function normalize(value, doc, visited = new Set()) {
  if (Array.isArray(value)) return value.map(item => normalize(item, doc, visited));
  if (!value || typeof value !== 'object') return value;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    const ref = value.$ref;
    if (visited.has(ref)) return { $ref: ref };
    const target = ref.slice(2).split('/').map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'))
      .reduce((current, part) => current?.[part], doc);
    if (target === undefined && doc === baseline) {
      unresolvedBaseline.add(ref);
      return { unresolvedHistoricalRef: ref };
    }
    assert.ok(target !== undefined, 'Unresolved candidate reference ' + ref);
    return normalize(target, doc, new Set([...visited, ref]));
  }
  return Object.fromEntries(Object.keys(value).sort()
    .filter(key => !['description', 'summary', 'example', 'examples', 'title', 'operationId', 'tags'].includes(key))
    .map(key => [key, normalize(value[key], doc, visited)]));
}
const before = operations(baseline);
const after = operations(candidate);
const removed = [...before.keys()].filter(key => !after.has(key));
const added = [...after.keys()].filter(key => !before.has(key));
const changed = [];
for (const [key, previous] of before) {
  if (!after.has(key)) continue;
  const current = after.get(key);
  const fields = ['parameters', 'requestBody', 'responses', 'security'].filter(field =>
    JSON.stringify(normalize(previous[field], baseline)) !== JSON.stringify(normalize(current[field], candidate)));
  if (fields.length) changed.push({ operation: key, fields });
}
const report = { baselineOperations: before.size, candidateOperations: after.size, removed, added, changed, unresolvedBaselineRefs: [...unresolvedBaseline].sort() };
writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
assert.equal(removed.length, 0, 'Removed API operations require explicit review');
