// Runs only against the guarded disposable PostgreSQL database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function verifyPlatformRuntime(db, schema, require) {
  const { eq, inArray } = require('drizzle-orm');
  const { LanguageRepository } = require('../dist/modules/platform/repositories/language.repository');
  const { CreateLanguageCommand } = require('../dist/modules/platform/application/commands/create-language.command');
  const { UpdateLanguageCommand } = require('../dist/modules/platform/application/commands/update-language.command');
  const { SellerAnalyticsRepository } = require('../dist/modules/platform/repositories/seller-analytics.repository');
  const { GetSellerAnalyticsOverviewQuery } = require('../dist/modules/platform/application/queries/get-seller-analytics-overview.query');
  const { ShopFollowRepository } = require('../dist/modules/shop/repositories/shop-follow.repository');
  const { ContentQueryService } = require('../dist/modules/content/application/queries/content.query');
  const { ArticleRepository } = require('../dist/modules/content/repositories/article.repository');
  const { CampaignRepository } = require('../dist/modules/content/repositories/campaign.repository');
  const executor = { client: db, getExecutor: tx => tx ?? db };
  const languages = new LanguageRepository(executor);
  const createLanguage = new CreateLanguageCommand(languages);
  const updateLanguage = new UpdateLanguageCommand(languages);
  const analytics = new SellerAnalyticsRepository(executor);
  const overview = new GetSellerAnalyticsOverviewQuery(analytics, new ShopFollowRepository(executor), new ContentQueryService(new ArticleRepository(executor), new CampaignRepository(executor)));
  const code = 'x-' + randomUUID().slice(0, 8);
  const owners = [randomUUID(), randomUUID()];
  const shops = [randomUUID(), randomUUID()];
  const products = [randomUUID(), randomUUID()];
  const variants = [randomUUID(), randomUUID()];
  const tag = 'platform-' + randomUUID().slice(0, 12);
  const until = new Date();
  const day = 86400000;
  const since = new Date(until.getTime() - 30 * day);
  const orderRows = [
    [0, 'COMPLETED', -1, '10.15', 2, 'Old name', '9.15'],
    [0, 'DELIVERED', -2, '20.25', 3, 'Renamed product', '19.25'],
    [0, 'CANCELLED', -3, '100.00', 100, 'Old name', '100.00'],
    [0, 'PROCESSING', -4, '30.00', 5, 'Old name', '30.00'],
    [0, 'COMPLETED', -31, '500.00', 50, 'Old name', '500.00'],
    [0, 'COMPLETED', 1, '600.00', 60, 'Old name', '600.00'],
    [1, 'COMPLETED', -1, '700.00', 70, 'Foreign product', '700.00'],
  ].map(([shopIndex,status,days,total,quantity,name,subtotal], i) => ({
    order: { id: randomUUID(), orderNumber: tag + '-' + i, userId: owners[1], shopId: shops[shopIndex], status, subtotal, total, createdAt: new Date(until.getTime() + days * day) },
    item: { productId: products[shopIndex], variantId: variants[shopIndex], productName: name, unitPrice: '1.00', quantity, subtotal },
  }));
  try {
    const attempts = await Promise.allSettled(Array.from({length: 3}, () =>
      createLanguage.execute({code, name: 'Platform fixture', isRtl: false, isActive: true}),
    ));
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
    assert.ok(attempts.filter(result => result.status === 'rejected').every(result => result.reason.getStatus() === 400));
    assert.equal((await updateLanguage.execute(code, {})).name, 'Platform fixture');
    assert.equal((await updateLanguage.execute(code, { isActive: false })).isActive, false);
    await assert.rejects(updateLanguage.execute(code + 'z', {}), e => e.getStatus() === 404);
    await db.transaction(async tx => {
      await tx.insert(schema.userTable).values(owners.map((id,i) => ({ id, firstName: 'Platform', lastName: 'Fixture', userName: tag + '-' + i })));
      await tx.insert(schema.shopTable).values(shops.map((id,i) => ({ id, ownerId: owners[i], slug: tag + '-shop-' + i, status: 'ACTIVE' })));
      await tx.insert(schema.productsTable).values(products.map((id,i) => ({ id, shopId: shops[i], slug: tag + '-product-' + i, productType: 'plant', status: 'ACTIVE' })));
      await tx.insert(schema.productVariantsTable).values(variants.map((id,i) => ({ id, productId: products[i], price: '1.00', isBase: true })));
      await tx.insert(schema.productTranslationsTable).values({ productId: products[0], locale: 'en', name: 'Current product name' });
      await tx.insert(schema.shopFollowsTable).values({ shopId: shops[0], userId: owners[1] });
      await tx.insert(schema.ordersTable).values(orderRows.map(row => row.order));
      await tx.insert(schema.orderItemsTable).values(orderRows.map(row => ({ ...row.item, orderId: row.order.id })));
    });
    assert.deepEqual(await analytics.getOrdersLast30Days(shops[0], since, until), { count: 3, revenue: '10.15' });
    const top = await analytics.getTopProducts(shops[0], since, until);
    assert.equal(top.length, 1);
    assert.equal(top[0].productId, products[0]);
    assert.equal(top[0].unitsSold, 5);
    assert.equal(top[0].revenue, '28.40');
    assert.equal((await analytics.findProducts(shops[0], products)).length, 1);
    const result = await overview.execute(shops[0], 'bn');
    assert.deepEqual(result.ordersLast30Days, { count: 3, revenue: '10.15' });
    assert.equal(result.topProducts.length, 1);
    assert.equal(result.topProducts[0].name, 'Current product name');
    assert.equal(result.topProducts[0].revenue, '28.40');
    assert.equal(result.followerCount, 1);
    assert.equal(result.publishedCampaignsCount, 0);
    assert.equal(result.publishedArticlesCount, 0);
    assert.deepEqual(await analytics.getOrdersLast30Days(randomUUID(), since, until), { count: 0, revenue: '0.00' });
    assert.deepEqual(await analytics.getTopProducts(randomUUID(), since, until), []);
    console.log('Platform database regression: atomic language creation, empty updates, analytics window, status policy, renamed product aggregation, decimal revenue and shop isolation verified.');
  } finally {
    await db.delete(schema.ordersTable).where(inArray(schema.ordersTable.id, orderRows.map(row => row.order.id)));
    await db.delete(schema.shopTable).where(inArray(schema.shopTable.id, shops));
    await db.delete(schema.userTable).where(inArray(schema.userTable.id, owners));
    await db.delete(schema.languagesTable).where(eq(schema.languagesTable.code, code));
  }
}
