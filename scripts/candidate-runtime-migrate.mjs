// Disposable CI experiment only; do not use this as a deployment command.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const { CI, NODE_ENV, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } =
  process.env;
if (
  CI !== 'true' ||
  NODE_ENV !== 'test' ||
  DB_HOST !== '127.0.0.1' ||
  DB_USER !== 'ci_candidate' ||
  !['ci_candidate', 'ci_candidate_runtime'].includes(DB_NAME)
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
} finally {
  await pool.end();
}
