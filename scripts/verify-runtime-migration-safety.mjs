// Run against the already migrated disposable CI database only.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';

assert.equal(process.env.CI, 'true');
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.DB_HOST, '127.0.0.1');
assert.equal(process.env.DB_USER, 'ci_database');
assert.equal(process.env.DB_NAME, 'ci_database_fresh');

const client = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: false,
  connectionTimeoutMillis: 10000,
});
const runMigration = () => promisify(execFile)(
  process.execPath, ['scripts/runtime-migrate.mjs'],
  { env: process.env, timeout: 30000 },
);
const ledger = async () => (await client.query(
  'SELECT id, hash, created_at::text AS created_at FROM drizzle.drizzle_migrations ORDER BY created_at, id',
)).rows;
const expectFailure = async (message) => {
  await assert.rejects(runMigration(), (error) =>
    error.code === 1 && message.test(error.stderr),
  );
};
const lockKey = '729640183119202601';

try {
  await client.connect();
  const before = await ledger();
  assert.ok(before.length > 0, 'Expected an already migrated fixture');
  await client.query('SELECT pg_advisory_lock($1::bigint)', [lockKey]);
  try {
    await expectFailure(/Another database migration is running/);
    assert.deepEqual(await ledger(), before);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1::bigint)', [lockKey]);
  }

  const first = before[0];
  try {
    await client.query(
      'UPDATE drizzle.drizzle_migrations SET hash = $1 WHERE id = $2',
      ['ci-invalid-hash', first.id],
    );
    const mismatched = await ledger();
    await expectFailure(/Existing migration history does not match/);
    assert.deepEqual(await ledger(), mismatched);
  } finally {
    await client.query(
      'UPDATE drizzle.drizzle_migrations SET hash = $1 WHERE id = $2',
      [first.hash, first.id],
    );
  }

  try {
    await client.query(
      'UPDATE drizzle.drizzle_migrations SET created_at = $1 WHERE id = $2',
      [String(BigInt(first.created_at) - 1n), first.id],
    );
    const mismatched = await ledger();
    await expectFailure(/Existing migration history does not match/);
    assert.deepEqual(await ledger(), mismatched);
  } finally {
    await client.query(
      'UPDATE drizzle.drizzle_migrations SET created_at = $1 WHERE id = $2',
      [first.created_at, first.id],
    );
  }

  // A successful retry proves the failed commands released their session locks.
  await runMigration();
  assert.deepEqual(await ledger(), before);
  console.log('Runtime migration lock, ledger refusal and safe retry verified.');
} finally {
  await client.end();
}
