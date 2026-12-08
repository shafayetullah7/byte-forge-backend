// Disposable CI experiment only; do not use this as a deployment command.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { CI, NODE_ENV, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } =
  process.env;
if (
  CI !== 'true' ||
  NODE_ENV !== 'test' ||
  DB_HOST !== '127.0.0.1' ||
  DB_USER !== 'ci_database' ||
  !['ci_database', 'ci_database_fresh'].includes(DB_NAME)
) {
  throw new Error('This experiment requires a disposable CI database');
}

const pool = new pg.Pool({
  host: DB_HOST,
  port: Number(DB_PORT),
  database: DB_NAME,
  user: DB_USER,
  password: DB_PASSWORD,
  ssl: false,
});

try {
  await migrate(drizzle(pool), {
    migrationsFolder: './src/_db/drizzle/migrations',
    migrationsTable: 'drizzle_migrations',
    migrationsSchema: 'drizzle',
  });
  const folder = './src/_db/drizzle/migrations';
  const journal = JSON.parse(readFileSync(folder + '/meta/_journal.json', 'utf8'));
  const ledger = await pool.query(
    'SELECT hash, created_at::text AS created_at FROM drizzle.drizzle_migrations ORDER BY created_at, id',
  );
  assert.deepEqual(
    ledger.rows,
    journal.entries.map((entry) => ({
      hash: createHash('sha256')
        .update(readFileSync(folder + '/' + entry.tag + '.sql'))
        .digest('hex'),
      created_at: String(entry.when),
    })),
  );
} finally {
  await pool.end();
}
