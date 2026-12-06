// Guard the append-only migration history independently of the working-tree diff.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = 'src/_db/drizzle/migrations';
const baseline = JSON.parse(readFileSync(new URL('./migration-history-baseline.json', import.meta.url), 'utf8'));
const journal = JSON.parse(readFileSync(join(root, 'meta/_journal.json'), 'utf8'));
assert.equal(journal.version, baseline.journal.version);
assert.equal(journal.dialect, baseline.journal.dialect);
assert.deepEqual(journal.entries.slice(0, baseline.journal.entries.length), baseline.journal.entries);
const gitBlobHash = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
for (const [path, expected] of Object.entries(baseline.blobs)) {
  assert.equal(gitBlobHash(readFileSync(join(root, path))), expected, 'Historical migration or snapshot changed: ' + path);
}
const tags = journal.entries.map(entry => entry.tag + '.sql').sort();
const sqlFiles = readdirSync(root).filter(name => name.endsWith('.sql')).sort();
assert.deepEqual(tags, sqlFiles);
assert.equal(new Set(tags).size, tags.length);
for (let i = 0; i < journal.entries.length; i++) {
  const entry = journal.entries[i];
  assert.ok(Number.isSafeInteger(entry.idx) && Number.isSafeInteger(entry.when));
  assert.ok(/^\d{4}_[a-z0-9_]+$/.test(entry.tag), 'Invalid migration tag');
  if (i > 0) {
    assert.ok(entry.idx > journal.entries[i - 1].idx, 'Migration indices must increase');
    assert.ok(entry.when > journal.entries[i - 1].when, 'Migration timestamps must increase');
  }
  assert.ok(readdirSync(join(root, 'meta')).includes(String(entry.idx).padStart(4, '0') + '_snapshot.json'), 'Missing snapshot for ' + entry.tag);
}
console.log('Migration history verified: ' + journal.entries.length + ' journal entries and ' + Object.keys(baseline.blobs).length + ' immutable historical SQL/snapshot files.');
