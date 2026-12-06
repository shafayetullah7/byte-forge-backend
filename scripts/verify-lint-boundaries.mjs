import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

const eslint = new ESLint();
for (const path of [
  'src/main.ts',
  'src/modules/order/repositories/order.repository.ts',
  'src/_db/drizzle/drizzle.module.ts',
]) {
  const config = await eslint.calculateConfigForFile(path);
  const legacy = config.rules['@typescript-eslint/no-restricted-imports'];
  assert.equal(legacy?.[0], 2, 'Legacy import restriction must be an error: ' + path);
  for (const prefix of ['@/api', '@/_repositories', '@/common']) {
    assert.ok(legacy[1].paths.some(entry => entry.name === prefix));
    assert.ok(legacy[1].patterns.some(entry => entry.group.includes(prefix + '/**')));
  }
  const schema = config.rules['no-restricted-imports'];
  if (path === 'src/main.ts') {
    assert.equal(schema?.[0], 1, 'Schema import restriction must remain a warning');
    assert.ok(schema[1].paths.some(entry => entry.name === '@/_db/drizzle/schema'));
    assert.ok(schema[1].patterns.some(entry => entry.group.includes('@/_db/drizzle/schema/*')));
  } else {
    assert.ok(!schema || schema[0] === 0, 'Repository and database schema access must remain allowed: ' + path);
  }
}
console.log('Verified independent legacy-import errors and schema-import warnings.');
