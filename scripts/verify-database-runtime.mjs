// Run only against the disposable CI databases. Test the actual compiled ORM
// schema, not a separate approximation of the application's tables.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { verifyCommerceRuntime } from './verify-commerce-runtime.mjs';
import { verifySearchRuntime } from './verify-search-runtime.mjs';
import { verifyPlatformRuntime } from './verify-platform-runtime.mjs';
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
assert.equal(process.env.DB_HOST, '127.0.0.1');
assert.equal(process.env.DB_USER, 'ci_database');
assert.ok(['ci_database', 'ci_database_fresh'].includes(process.env.DB_NAME));
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const db = drizzle(pool, { schema });
const { SubscriptionCouponRepository } = require('../dist/modules/subscription/repositories/subscription-coupon.repository');
const { SubscriptionStripeWebhookEventRepository } = require('../dist/modules/subscription/repositories/subscription-stripe-webhook-event.repository');
const { ShopSubscriptionRepository } = require('../dist/modules/subscription/repositories/shop-subscription.repository');
const executor = { getExecutor: (tx) => tx ?? db };
const coupons = new SubscriptionCouponRepository(executor);
const events = new SubscriptionStripeWebhookEventRepository(executor);
const subscriptions = new ShopSubscriptionRepository(executor);
const categoryId = 'a3df0d77-6872-49d8-8a45-7fc255920001';
const translationId = 'a3df0d77-6872-49d8-8a45-7fc255920002';
const userId = 'a3df0d77-6872-49d8-8a45-7fc255920003';
const identityId = 'a3df0d77-6872-49d8-8a45-7fc255920004';
const authSub = 'a3df0d77-6872-49d8-8a45-7fc255920005';
const verifiedAt = new Date('2026-01-02T03:04:05.000Z');
const mode = process.argv[2];
assert.ok(['seed', 'verify'].includes(mode));
try {
  // Verify what PostgreSQL actually recorded, not just the on-disk journal.
  const migrations = 'src/_db/drizzle/migrations';
  const journal = JSON.parse(readFileSync(migrations + '/meta/_journal.json', 'utf8'));
  const ledger = await pool.query('SELECT hash, created_at::text AS created_at FROM drizzle.drizzle_migrations ORDER BY created_at, id');
  assert.deepEqual(ledger.rows, journal.entries.map(entry => ({
    hash: createHash('sha256').update(readFileSync(migrations + '/' + entry.tag + '.sql')).digest('hex'),
    created_at: String(entry.when),
  })));
  const invalidConstraints = await pool.query(`
    SELECT c.conname FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND NOT c.convalidated
  `);
  assert.deepEqual(invalidConstraints.rows, []);
  const invalidIndexes = await pool.query(`
    SELECT i.relname FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
    JOIN pg_namespace n ON n.oid = i.relnamespace
    WHERE n.nspname = 'public' AND (NOT x.indisvalid OR NOT x.indisready)
  `);
  assert.deepEqual(invalidIndexes.rows, []);
  console.log('Applied migration ledger, validated constraints and ready indexes verified.');
  if (mode === 'seed') {
    await db.transaction(async (tx) => {
      await tx.insert(languagesTable).values([
        { code: 'en', name: 'English' },
        { code: 'bn', name: 'Bengali' },
      ]).onConflictDoNothing();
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
  // Exercise the real subscription repositories with independent PostgreSQL
  // transactions. Random fixture identifiers also allow repeated verification.
  const couponCode = 'CI-' + randomUUID();
  const coupon = await coupons.create({
    code: couponCode, durationValue: 1, durationUnit: 'DAY', maxRedemptions: 1,
  });
  const eventId = 'evt_ci_' + randomUUID();
  const rollbackEventId = 'evt_ci_' + randomUUID();
  try {
    const increments = await Promise.all(Array.from({ length: 4 }, () =>
      db.transaction((tx) => coupons.tryIncrementRedemptionCount(coupon.id, tx)),
    ));
    assert.equal(increments.filter(Boolean).length, 1);
    assert.equal((await coupons.findById(coupon.id)).redemptionCount, 1);
    await db.transaction((tx) => coupons.update(coupon.id, { maxRedemptions: 2 }, tx));
    await assert.rejects(db.transaction(async (tx) => {
      assert.equal(await coupons.tryIncrementRedemptionCount(coupon.id, tx), true);
      throw Error('intentional coupon rollback');
    }), /intentional coupon rollback/);
    assert.equal((await coupons.findById(coupon.id)).redemptionCount, 1);

    const deliveries = await Promise.all(Array.from({ length: 4 }, () =>
      db.transaction((tx) => events.tryInsertEvent(eventId, 'invoice.paid', tx)),
    ));
    assert.equal(deliveries.filter(Boolean).length, 1);
    await assert.rejects(db.transaction(async (tx) => {
      assert.equal(await events.tryInsertEvent(rollbackEventId, 'invoice.paid', tx), true);
      throw Error('intentional webhook rollback');
    }), /intentional webhook rollback/);
    assert.equal(await events.findByStripeEventId(rollbackEventId), null);
    assert.equal(await db.transaction((tx) =>
      events.tryInsertEvent(rollbackEventId, 'invoice.paid', tx)), true);

    // Hold the actual shop advisory lock in one connection and verify that a
    // second connection cannot acquire its normalized equivalent.
    const lockShop = randomUUID();
    const { sql } = require('drizzle-orm');
    await db.transaction(async (tx) => {
      await subscriptions.acquireShopLock(lockShop, tx);
      await assert.rejects(db.transaction(async (other) => {
        await other.execute(sql`SET LOCAL lock_timeout = '200ms'`);
        await subscriptions.acquireShopLock(lockShop.toUpperCase(), other);
      }), (error) => error?.code === '55P03' || error?.cause?.code === '55P03');
    });
    await db.transaction((tx) => subscriptions.acquireShopLock(lockShop, tx));
    console.log('Subscription database regression: concurrent coupon cap, rollback, webhook deduplication and normalized advisory lock verified.');
  } finally {
    await db.delete(schema.subscriptionCouponsTable).where(eq(schema.subscriptionCouponsTable.id, coupon.id));
    await db.delete(schema.subscriptionStripeWebhookEventsTable).where(eq(schema.subscriptionStripeWebhookEventsTable.stripeEventId, eventId));
    await db.delete(schema.subscriptionStripeWebhookEventsTable).where(eq(schema.subscriptionStripeWebhookEventsTable.stripeEventId, rollbackEventId));
  }
  await verifyCommerceRuntime(db, schema, require);
  await verifySearchRuntime(db, schema, require);
  await verifyPlatformRuntime(db, schema, require);
  console.log('Database fixture verified: relations, decimal precision, timestamps, generated columns, unique/FK constraints, rollback and preserved data.');
} finally {
  await pool.end();
}
