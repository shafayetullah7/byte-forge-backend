// Called only by the disposable PostgreSQL runtime regression.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function verifySearchRuntime(db, schema, require) {
  const { inArray, eq } = require('drizzle-orm');
  const { SearchSuggestQuery } = require('../dist/modules/search/application/queries/search-suggest.query');
  const { CheckSellerSubscriptionQuery } = require('../dist/modules/subscription/application/queries/check-seller-subscription.query');
  const query = new SearchSuggestQuery({ client: db }, new CheckSellerSubscriptionQuery({}, { client: db }));
  const tag = 'q' + randomUUID().replaceAll('-', '').slice(0, 12);
  const shops = [
    { id: randomUUID(), ownerId: randomUUID(), status: 'ACTIVE', suffix: 'active' },
    { id: randomUUID(), ownerId: randomUUID(), status: 'SUSPENDED', suffix: 'suspended' },
    { id: randomUUID(), ownerId: randomUUID(), status: 'ACTIVE', suffix: 'expired' },
    { id: randomUUID(), ownerId: randomUUID(), status: 'ACTIVE', suffix: 'unentitled' },
  ];
  const shopIds = shops.map(s => s.id);
  const userIds = shops.map(s => s.ownerId);
  const activeShop = shops[0];
  const plants = Array.from({ length: 22 }, (_, i) => ({
    id: randomUUID(), shopId: activeShop.id, slug: tag + '-plant-' + i,
    productType: 'plant', status: 'ACTIVE',
  }));
  // Only the first name is a prefix match; the rest match a description.
  plants[0].slug = 'prefix-' + tag;
  for (let i = 1; i < plants.length; i++) plants[i].slug = 'candidate-' + tag + '-' + i;
  const hidden = [
    { shopId: activeShop.id, status: 'DRAFT', productType: 'plant' },
    { shopId: activeShop.id, status: 'ARCHIVED', productType: 'plant' },
    { shopId: activeShop.id, status: 'ACTIVE', productType: 'pot' },
    ...shops.slice(1).map(shop => ({ shopId: shop.id, status: 'ACTIVE', productType: 'plant' })),
  ].map((product, i) => ({ ...product, id: randomUUID(), slug: tag + '-hidden-' + i }));
  const now = Date.now();
  try {
    await db.transaction(async tx => {
      await tx.insert(schema.userTable).values(shops.map(s => ({
        id: s.ownerId, firstName: 'Search', lastName: 'Fixture', userName: tag + '-' + s.suffix,
      })));
      await tx.insert(schema.shopTable).values(shops.map(s => ({
        id: s.id, ownerId: s.ownerId, status: s.status, slug: 'nursery-' + tag + '-' + s.suffix,
      })));
      await tx.insert(schema.shopSubscriptionsTable).values(shops.slice(0, 3).map(s => ({
        shopId: s.id, currentPeriodEnd: new Date(now + (s.suffix === 'expired' ? -86400000 : 86400000)),
        status: s.suffix === 'expired' ? 'EXPIRED' : 'ACTIVE', billingProvider: 'ADMIN',
      })));
      await tx.insert(schema.shopTranslationsTable).values(shops.map(s => ({
        shopId: s.id, locale: 'en', name: 'Nursery ' + s.suffix + ' ' + tag, tagline: 'Fixture tagline',
      })));
      const [address] = await tx.insert(schema.shopAddressTable).values({
        shopId: activeShop.id, postalCode: '1000',
      }).returning();
      await tx.insert(schema.shopAddressTranslationsTable).values({
        addressId: address.id, locale: 'en', country: 'Bangladesh', division: 'Dhaka', district: 'Dhaka', street: 'Fixture',
      });
      await tx.insert(schema.productsTable).values([...plants, ...hidden]);
      await tx.insert(schema.productTranslationsTable).values(plants.map((plant, i) => ({
        productId: plant.id, locale: 'en',
        name: i === 0 ? tag + ' Prefix' : 'A plant ' + i,
        shortDescription: tag + ' plants',
      })));
      await tx.insert(schema.productTranslationsTable).values({
        productId: plants[1].id, locale: 'bn', name: 'বাংলা ' + tag,
      });
      await tx.insert(schema.plantDetailsTable).values({
        productId: plants[2].id, scientificName: 'Scientific ' + tag, commonNames: 'Common ' + tag,
      });
    });
    const all = (await query.execute({ q: tag, limit: 20 }, 'en')).items;
    assert.equal(all.length, 20);
    assert.equal(all[0].slug, plants[0].slug);
    assert.ok(all.every(item => !item.slug.includes('-hidden-')));
    assert.ok(all.every(item => !shops.slice(1).some(shop => item.slug === 'nursery-' + tag + '-' + shop.suffix)));
    assert.deepEqual((await query.execute({ q: tag, limit: 20 }, 'en')).items, all);
    const onlyPlants = (await query.execute({ q: tag + ' plants', limit: 20 }, 'en')).items;
    assert.equal(onlyPlants.length, 20);
    assert.ok(onlyPlants.every(item => item.type === 'plant'));
    const fallback = (await query.execute({ q: tag + ' Prefix', limit: 1 }, 'bn')).items;
    assert.equal(fallback[0].name, tag + ' Prefix');
    const translated = (await query.execute({ q: 'বাংলা ' + tag, limit: 1 }, 'bn')).items;
    assert.equal(translated[0].name, 'বাংলা ' + tag);
    const nursery = (await query.execute({ q: 'Nursery active ' + tag, limit: 1 }, 'bn')).items;
    assert.equal(nursery[0].type, 'shop');
    assert.equal(nursery[0].subtitle, 'Dhaka');
    for (const q of ['Scientific ' + tag, 'Common ' + tag]) {
      assert.equal((await query.execute({ q, limit: 1 })).items[0].slug, plants[2].slug);
    }
    assert.deepEqual((await query.execute({ q: tag + '%_', limit: 20 })).items, []);
    await db.update(schema.productTranslationsTable).set({ name: tag + '%_literal' })
      .where(eq(schema.productTranslationsTable.productId, plants[0].id));
    assert.equal((await query.execute({ q: tag + '%_', limit: 20 })).items[0].slug, plants[0].slug);
    // Revoking entitlement must hide both the shop and all its plants.
    await db.update(schema.shopSubscriptionsTable).set({ currentPeriodEnd: new Date(now - 86400000) })
      .where(eq(schema.shopSubscriptionsTable.shopId, activeShop.id));
    assert.deepEqual((await query.execute({ q: tag, limit: 20 })).items, []);
    console.log('Search database regression: global ranking/limit, literal patterns, locale fallback, text fields and public visibility verified.');
  } finally {
    await db.delete(schema.shopTable).where(inArray(schema.shopTable.id, shopIds));
    await db.delete(schema.userTable).where(inArray(schema.userTable.id, userIds));
  }
}
