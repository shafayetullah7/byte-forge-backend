// Run only against the disposable CI databases. Test the actual compiled ORM
// schema, not a separate approximation of the application's tables.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
require('tsconfig-paths').register({
  baseUrl: resolve('dist'),
  paths: { '@/*': ['*'], '@/libs/*': ['libs/*'], '@/modules/*': ['modules/*'] },
});
const { Pool } = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const { eq } = require('drizzle-orm');
const schema = require('../dist/_db/drizzle/schema');
const { languagesTable, categoriesTable, categoryTranslationsTable, userTable, userIdentityTable } = schema;
assert.equal(process.env.NODE_ENV, 'test');
assert.ok(['ci_database', 'ci_database_fresh'].includes(process.env.DB_NAME));
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const db = drizzle(pool, { schema });
const categoryId = 'a3df0d77-6872-49d8-8a45-7fc255920001';
const translationId = 'a3df0d77-6872-49d8-8a45-7fc255920002';
const userId = 'a3df0d77-6872-49d8-8a45-7fc255920003';
const identityId = 'a3df0d77-6872-49d8-8a45-7fc255920004';
const authSub = 'a3df0d77-6872-49d8-8a45-7fc255920005';
const verifiedAt = new Date('2026-01-02T03:04:05.000Z');
const mode = process.argv[2];
assert.ok(['seed', 'verify'].includes(mode));
try {
  if (mode === 'seed') {
    await db.transaction(async (tx) => {
      await tx.insert(languagesTable).values({ code: 'en', name: 'English' }).onConflictDoNothing();
      await tx.insert(categoriesTable).values({ id: categoryId, slug: 'ci-database-fixture', commissionRate: '12.34', isActive: true });
      await tx.insert(categoryTranslationsTable).values({ id: translationId, categoryId, locale: 'en', name: 'Database fixture' });
      await tx.insert(userTable).values({ id: userId, firstName: 'Database', lastName: 'Fixture', userName: 'ci-database-fixture', email: 'ci-database@example.invalid', emailVerifiedAt: verifiedAt });
      await tx.insert(userIdentityTable).values({ id: identityId, localUserId: userId, authSub });
    });
  }
  const category = await db.query.categoriesTable.findFirst({
    where: eq(categoriesTable.id, categoryId),
    with: { translations: true },
  });
  assert.equal(category?.commissionRate, '12.34');
  assert.equal(category?.translations.length, 1);
  assert.equal(category?.translations[0].name, 'Database fixture');
  assert.ok(category?.createdAt instanceof Date);
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.id, userId),
    with: { identity: true },
  });
  assert.equal(user?.emailVerified, true);
  assert.equal(user?.emailVerifiedAt?.toISOString(), verifiedAt.toISOString());
  assert.equal(user?.identity?.authSub, authSub);
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.update(categoriesTable).set({ commissionRate: '99.99' }).where(eq(categoriesTable.id, categoryId));
      throw new Error('intentional rollback');
    }),
    /intentional rollback/,
  );
  const [after] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, categoryId));
  assert.equal(after.commissionRate, '12.34');
  await assert.rejects(
    db.insert(categoriesTable).values({ slug: 'ci-database-fixture' }),
    (error) => error?.code === '23505' || error?.cause?.code === '23505',
  );
  await assert.rejects(
    db.insert(categoryTranslationsTable).values({ categoryId: 'a3df0d77-6872-49d8-8a45-7fc255920099', locale: 'en', name: 'Orphan' }),
    (error) => error?.code === '23503' || error?.cause?.code === '23503',
  );
  console.log('Database fixture verified: relations, decimal precision, timestamps, generated columns, unique/FK constraints, rollback and preserved data.');
} finally {
  await pool.end();
}
