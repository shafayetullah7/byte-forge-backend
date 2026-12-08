import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const environment = process.env.NODE_ENV || 'development';
if (!['development', 'test', 'production'].includes(environment)) {
  throw new Error('Invalid migration environment');
}
dotenv.config({ path: `.env.${environment}` });

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error('Missing database configuration: ' + name);
  return value;
};
const port = Number(required('DB_PORT'));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Invalid DB_PORT');
}
const folder = resolve('src/_db/drizzle/migrations');
const journal = JSON.parse(readFileSync(resolve(folder, 'meta/_journal.json'), 'utf8'));
const expected = journal.entries.map((entry) => ({
  hash: createHash('sha256').update(readFileSync(resolve(folder, entry.tag + '.sql'))).digest('hex'),
  created_at: String(entry.when),
}));

const client = new pg.Client({
  host: required('DB_HOST'),
  port,
  database: required('DB_NAME'),
  user: required('DB_USER'),
  password: required('DB_PASSWORD'),
  ssl: process.env.DB_SSL === 'true',
  connectionTimeoutMillis: 10000,
});

// Session-scoped lock: the same connection owns the lock and runs migrations.
// Concurrent invocations fail safely instead of racing on migration history.
const lockKey = '729640183119202601';
const ledger = async () => {
  const { rows: [table] } = await client.query(
    "SELECT to_regclass('drizzle.drizzle_migrations') AS name",
  );
  if (!table.name) return [];
  const { rows } = await client.query(
    'SELECT hash, created_at::text AS created_at FROM drizzle.drizzle_migrations ORDER BY created_at, id',
  );
  return rows;
};

try {
  await client.connect();
  const { rows: [lock] } = await client.query(
    'SELECT pg_try_advisory_lock($1::bigint) AS acquired',
    [lockKey],
  );
  if (!lock.acquired) throw new Error('Another database migration is running');
  const before = await ledger();
  assert.ok(
    before.length <= expected.length &&
      before.every((row, index) =>
        row.hash === expected[index].hash &&
        row.created_at === expected[index].created_at),
    'Existing migration history does not match the committed journal',
  );
  await migrate(drizzle(client), {
    migrationsFolder: folder,
    migrationsTable: 'drizzle_migrations',
    migrationsSchema: 'drizzle',
  });
  assert.deepEqual(await ledger(), expected, 'Migration ledger verification failed');
  console.log('Database migrations and ledger verified.');
} finally {
  // Ending the dedicated session releases the lock even after migration failure.
  await client.end();
}
