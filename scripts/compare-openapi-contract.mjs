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
const annotations = new Set(['description', 'summary', 'example', 'examples', 'title', 'operationId', 'tags']);
const keyedMaps = new Set(['properties', 'patternProperties', 'dependentSchemas', '$defs', 'definitions', 'headers', 'content', 'responses', 'securitySchemes']);
function resolveLocalRef(doc, ref) {
  return ref.slice(2).split('/').map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((current, part) => current && Object.hasOwn(current, part) ? current[part] : undefined, doc);
}
// Validate references even in newly added operations and unused components.
function validateCandidateRefs(value) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    assert.ok(resolveLocalRef(candidate, value.$ref) !== undefined, 'Unresolved candidate reference ' + value.$ref);
  }
  for (const child of Object.values(value)) validateCandidateRefs(child);
}
validateCandidateRefs(candidate);
function normalize(value, doc, visited = new Set(), preserveKeys = false) {
  if (Array.isArray(value)) return value.map(item => normalize(item, doc, visited, preserveKeys));
  if (!value || typeof value !== 'object') return value;
  if (typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
    const ref = value.$ref;
    if (visited.has(ref)) return { $ref: ref };
    const target = resolveLocalRef(doc, ref);
    if (target === undefined && doc === baseline) {
      unresolvedBaseline.add(ref);
      return { unresolvedHistoricalRef: ref };
    }
    assert.ok(target !== undefined, 'Unresolved candidate reference ' + ref);
    return normalize(target, doc, new Set([...visited, ref]));
  }
  return Object.fromEntries(Object.keys(value).sort()
    .filter(key => preserveKeys || !annotations.has(key))
    .map(key => [key, normalize(value[key], doc, visited, !preserveKeys && keyedMaps.has(key))]));
}
// Keep the original structural comparison, but preserve exact normalized
// field differences in a separate review section of the artifact. A delta
// is evidence about documentation, never automatic runtime compatibility.
const escapePointer = value => String(value).replaceAll('~', '~0').replaceAll('/', '~1');
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const constraintNames = new Set([
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
  'minLength', 'maxLength', 'minItems', 'maxItems', 'minProperties',
  'maxProperties', 'pattern', 'format', 'enum', 'required', 'default',
  'nullable', 'additionalProperties', 'multipleOf',
]);
function deltaKind(field, path, beforeValue, afterValue) {
  if (beforeValue?.unresolvedHistoricalRef || afterValue?.unresolvedHistoricalRef) return 'historical-reference';
  if (field === 'security') return 'security-metadata';
  if (field === 'responses' && /^\/([45][0-9][0-9])(?:\/|$)/.test(path)) return 'error-contract';
  if (field === 'responses') return 'success-or-other-response';
  if (constraintNames.has(path.split('/').at(-1))) return 'request-constraint';
  return 'request-shape';
}
function collectDeltas(field, previous, current, path = '') {
  if (equal(previous, current)) return [];
  if (object(previous) && object(current) &&
      !previous.unresolvedHistoricalRef && !current.unresolvedHistoricalRef) {
    return [...new Set([...Object.keys(previous), ...Object.keys(current)])].sort().flatMap(key =>
      collectDeltas(field, previous[key], current[key], path + '/' + escapePointer(key)));
  }
  // Parameter arrays are named by location and name; preserve genuinely
  // ambiguous or positional arrays instead of treating them as maps.
  if (field === 'parameters' && path === '' && Array.isArray(previous) && Array.isArray(current)) {
    const asMap = list => {
      const entries = list.map(p => [p && p.in + ':' + p.name, p]);
      return entries.every(([key, p]) => key && typeof p.in === 'string' && typeof p.name === 'string') &&
        new Set(entries.map(([key]) => key)).size === entries.length ? Object.fromEntries(entries) : null;
    };
    const a = asMap(previous), b = asMap(current);
    if (a && b) {
      const named = collectDeltas(field, a, b, '/by-name');
      if (named.length) return named;
      return [{ field, path: '/', kind: 'parameter-order-only', change: 'modified', before: previous, after: current }];
    }
  }
  return [{
    field, path: path || '/',
    kind: deltaKind(field, path, previous, current),
    change: previous === undefined ? 'added' : current === undefined ? 'removed' : 'modified',
    ...(previous === undefined ? {} : { before: previous }),
    ...(current === undefined ? {} : { after: current }),
  }];
}
const before = operations(baseline);
const after = operations(candidate);
const removed = [...before.keys()].filter(key => !after.has(key));
const added = [...after.keys()].filter(key => !before.has(key));
const changed = [];
const operationDetails = [];
for (const [key, previous] of before) {
  if (!after.has(key)) continue;
  const current = after.get(key);
  const fields = [];
  const deltas = [];
  for (const field of ['parameters', 'requestBody', 'responses', 'security']) {
    const a = normalize(previous[field], baseline, new Set(), field === 'security');
    const b = normalize(current[field], candidate, new Set(), field === 'security');
    if (equal(a, b)) continue;
    fields.push(field);
    deltas.push(...collectDeltas(field, a, b));
  }
  if (fields.length) {
    changed.push({ operation: key, fields });
    operationDetails.push({ operation: key, deltas });
  }
}
const fieldCounts = Object.fromEntries(
  ['parameters', 'requestBody', 'responses', 'security'].map(field => [
    field, changed.filter(entry => entry.fields.includes(field)).length,
  ]),
);
const reviewGroups = {
  securityOnly: changed.filter(entry => entry.fields.length === 1 && entry.fields[0] === 'security').map(entry => entry.operation),
  requestContract: changed.filter(entry => entry.fields.some(field => field === 'parameters' || field === 'requestBody')).map(entry => entry.operation),
  responseContract: changed.filter(entry => entry.fields.includes('responses')).map(entry => entry.operation),
};
const detailCounts = Object.create(null);
for (const entry of operationDetails) for (const delta of entry.deltas) {
  detailCounts[delta.kind] = (detailCounts[delta.kind] ?? 0) + 1;
}
const securitySchemeChanges = collectDeltas('security', normalize(baseline.components?.securitySchemes, baseline, new Set(), true), normalize(candidate.components?.securitySchemes, candidate, new Set(), true));
const report = { fieldCounts, reviewGroups, detailCounts, securitySchemeChanges, baselineOperations: before.size, candidateOperations: after.size, removed, added, changed, unresolvedBaselineRefs: [...unresolvedBaseline].sort() };
writeFileSync(reportFile, JSON.stringify({ ...report, operationDetails }, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
assert.equal(removed.length, 0, 'Removed API operations require explicit review');
