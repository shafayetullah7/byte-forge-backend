// Runs only against the guarded disposable PostgreSQL database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function verifyPlatformRuntime(db, schema, require) {
  const { eq, inArray, sql } = require('drizzle-orm');
  const { LanguageRepository } = require('../dist/modules/platform/repositories/language.repository');
  const { CreateLanguageCommand } = require('../dist/modules/platform/application/commands/create-language.command');
  const { UpdateLanguageCommand } = require('../dist/modules/platform/application/commands/update-language.command');
  const { SellerAnalyticsRepository } = require('../dist/modules/platform/repositories/seller-analytics.repository');
  const { GetSellerAnalyticsOverviewQuery } = require('../dist/modules/platform/application/queries/get-seller-analytics-overview.query');
  const { ShopFollowRepository } = require('../dist/modules/shop/repositories/shop-follow.repository');
  const { ShopFollowerCountQuery } = require('../dist/modules/shop/application/queries/shop-follower-count.query');
  const { ContentQueryService } = require('../dist/modules/content/application/queries/content.query');
  const { ArticleRepository } = require('../dist/modules/content/repositories/article.repository');
  const { CampaignRepository } = require('../dist/modules/content/repositories/campaign.repository');
  const { OrderRepository } = require('../dist/modules/order/repositories/order.repository');
  const { UserAddressRepository } = require('../dist/modules/user/repositories/user-address.repository');
  const { GetAddressesQuery } = require('../dist/modules/user/application/queries/get-addresses.query');
  const { GetAddressByIdQuery } = require('../dist/modules/user/application/queries/get-address-by-id.query');
  const executor = { client: db, getExecutor: tx => tx ?? db };
  const orders = new OrderRepository(executor);
  const addresses = new UserAddressRepository(executor);
  const listAddresses = new GetAddressesQuery(addresses);
  const getAddress = new GetAddressByIdQuery(addresses);
  const { DeleteAddressCommand } = require('../dist/modules/user/application/commands/delete-address.command');
  const { SetDefaultAddressCommand } = require('../dist/modules/user/application/commands/set-default-address.command');
  const { CreateAddressCommand } = require('../dist/modules/user/application/commands/create-address.command');
  const { UpdateAddressCommand } = require('../dist/modules/user/application/commands/update-address.command');
  const mutationDb = { ...executor, transaction: callback => db.transaction(callback) };
  const deleteAddress = new DeleteAddressCommand(addresses, mutationDb);
  const setDefault = new SetDefaultAddressCommand(addresses, mutationDb);
  const createAddress = new CreateAddressCommand(addresses, mutationDb);
  const updateAddress = new UpdateAddressCommand(addresses, mutationDb);
  const languages = new LanguageRepository(executor);
  const createLanguage = new CreateLanguageCommand(languages);
  const updateLanguage = new UpdateLanguageCommand(languages);
  const analytics = new SellerAnalyticsRepository(executor);
  const overview = new GetSellerAnalyticsOverviewQuery(analytics, new ShopFollowerCountQuery(new ShopFollowRepository(executor)), new ContentQueryService(new ArticleRepository(executor), new CampaignRepository(executor)));
  const code = 'x-' + randomUUID().slice(0, 8);
  const owners = [randomUUID(), randomUUID()];
  const shops = [randomUUID(), randomUUID()];
  const products = [randomUUID(), randomUUID()];
  const variants = [randomUUID(), randomUUID()];
  const groups = [randomUUID(), randomUUID(), randomUUID()];
  const districtId = randomUUID(), divisionId = randomUUID();
  const addressIds = Array.from({ length: 4 }, () => randomUUID());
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
      await tx.insert(schema.orderGroupsTable).values(groups.map((id,i) => ({
        id, userId: owners[1], totalAmount: ['130.40', '30.00', '0.00'][i],
      })));
      for (const i of [0, 1, 2, 4]) orderRows[i].order.groupId = groups[0];
      orderRows[3].order.groupId = groups[1];
      await tx.insert(schema.ordersTable).values(orderRows.map(row => row.order));
      await tx.insert(schema.divisionsTable).values({ id: divisionId, code: code });
      await tx.insert(schema.districtsTable).values({ id: districtId, divisionId, code: code });
      await tx.insert(schema.divisionTranslationsTable).values({ divisionId, locale: 'en', name: 'Fixture division' });
      await tx.insert(schema.districtTranslationsTable).values({ districtId, locale: 'en', name: 'Fixture district' });
      await tx.insert(schema.userAddressesTable).values(addressIds.map((id,i) => ({
        id, userId: i === 3 ? owners[0] : owners[1], type: i === 2 ? 'billing' : 'shipping',
        label: 'Fixture ' + i, recipientName: 'Fixture', phone: '123456789', addressLine1: 'Fixture',
        districtId, divisionId, createdAt: new Date(until.getTime() + i * 1000),
      })));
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
    const expected = { total: 6, pending: 0, processing: 1, shipped: 0, delivered: 4, cancelled: 1, revenue: '1110.15' };
    assert.deepEqual(await orders.getSellerOrderStats(shops[0]), expected);
    assert.deepEqual(await orders.getAdminOrderStats({ shopId: shops[0], userId: owners[1] }), expected);
    assert.deepEqual(await orders.getAdminOrderStats({ userId: owners[1] }), { ...expected, total: 7, delivered: 5, revenue: '1810.15' });
    assert.deepEqual(await orders.getBuyerOrderStats(owners[1]), { total: 3, active: 2, delivered: 1, cancelled: 1, totalSpent: '130' });
    assert.deepEqual(await orders.getBuyerOrderStats(owners[0]), { total: 0, active: 0, delivered: 0, cancelled: 0, totalSpent: '0' });
    assert.deepEqual(await orders.getSellerOrderStats(randomUUID()), { total: 0, pending: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0, revenue: '0.00' });
    const buyerGroups = filter => orders.getBuyerOrderGroupsPaginated({ userId: owners[1], ...filter });
    const ascPage = await buyerGroups({ sortBy: 'total', sortOrder: 'asc', limit: 1, page: 1 });
    assert.equal(ascPage.total, 3);
    assert.deepEqual(ascPage.groups.map(group => group.id), [groups[2]]);
    const secondPage = await buyerGroups({ sortBy: 'total', sortOrder: 'asc', limit: 1, page: 2 });
    assert.deepEqual(secondPage.groups.map(group => group.id), [groups[1]]);
    const descending = await buyerGroups({ sortBy: 'total', sortOrder: 'desc', limit: 1 });
    assert.deepEqual(descending.groups.map(group => group.id), [groups[0]]);
    const completed = await buyerGroups({ orderStatus: 'COMPLETED' });
    assert.equal(completed.total, 1);
    assert.equal(completed.groups[0].id, groups[0]);
    assert.equal(completed.groups[0].orders.length, 4);
    assert.equal((await buyerGroups({ orderStatus: 'PROCESSING', search: 'old name' })).total, 1);
    assert.equal((await buyerGroups({ orderStatus: 'COMPLETED', search: 'renamed product' })).total, 0);
    assert.equal((await buyerGroups({ paymentStatus: 'PENDING' })).total, 2);
    assert.equal((await buyerGroups({ search: 'foreign product' })).total, 0);
    assert.equal((await buyerGroups({ search: tag + '-0' })).total, 1);
    assert.equal((await buyerGroups({ orderStatus: 'COMPLETED', page: 2, limit: 1 })).groups.length, 0);
    assert.equal((await orders.getBuyerOrderGroupsPaginated({ userId: owners[0], orderStatus: 'COMPLETED' })).total, 0);
    console.log('Order pagination regression: database-side filters, same-order conjunction, full group contents, sort direction and owner isolation verified.');

    const { WishlistRepository } = require('../dist/modules/cart/repositories/wishlist.repository');
    const wishlist = new WishlistRepository(mutationDb);
    assert.deepEqual(await wishlist.listItems(owners[0]), []);
    assert.equal(await wishlist.hasItem(owners[0], variants[0]), false);
    await wishlist.addItem(owners[1], variants[0]);
    await wishlist.addItem(owners[1], variants[1]);
    assert.equal(await wishlist.hasItem(owners[1], variants[0]), true);
    assert.equal(await wishlist.hasItem(owners[0], variants[0]), false);
    assert.deepEqual((await wishlist.listItems(owners[1])).map(item => item.variantId).sort(), [...variants].sort());
    assert.deepEqual(await wishlist.listItems(owners[0]), []);
    await wishlist.removeItem(owners[1], variants[0]);
    assert.equal(await wishlist.hasItem(owners[1], variants[0]), false);
    await wishlist.removeItem(owners[1], variants[1]);
    assert.deepEqual(await wishlist.listItems(owners[1]), []);
    console.log('Wishlist regression: single-query reads preserve membership and owner isolation.');
    const pagination = { page: 2, limit: 1, sortBy: 'createdAt', sortOrder: 'desc', type: 'shipping' };
    const page = await listAddresses.execute(owners[1], 'bn', pagination);
    assert.equal(page.total, 2);
    assert.deepEqual(page.addresses.map(row => row.id), [addressIds[1]]);
    assert.equal(page.addresses[0].city, 'Fixture district');
    assert.equal((await listAddresses.execute(owners[1], 'en', { ...pagination, page: 3 })).addresses.length, 0);
    assert.equal((await listAddresses.execute(owners[1], 'en', { ...pagination, page: 1, type: 'both' })).total, 3);
    assert.equal((await getAddress.execute(addressIds[0], owners[1])).id, addressIds[0]);
    await assert.rejects(getAddress.execute(addressIds[3], owners[1]), e => e.getStatus() === 404);
    // The owner lock serializes address writes but must permit FK KEY SHARE.
    await db.transaction(async ownerTx => {
      await addresses.lockOwner(owners[1], ownerTx);
      await db.transaction(async checkoutTx => {
        await checkoutTx.execute(sql`set local lock_timeout = '2s'`);
        const [owner] = await checkoutTx.select({ id: schema.userTable.id })
          .from(schema.userTable).where(eq(schema.userTable.id, owners[1])).for('key share');
        assert.equal(owner.id, owners[1]);
      });
    });
    const untouchedBefore = await addresses.findById(addressIds[2]);
    assert.deepEqual(await updateAddress.execute(addressIds[2], owners[1], {}), untouchedBefore);
    assert.deepEqual(await addresses.findById(addressIds[2]), untouchedBefore);
    await assert.rejects(updateAddress.execute(addressIds[3], owners[1], {}), e => e.statusCode === 404);
    await Promise.all(addressIds.slice(0, 2).map(id => setDefault.execute(id, owners[1])));
    const afterDefault = await addresses.findMany({ userId: owners[1], type: 'shipping' });
    assert.equal(afterDefault.filter(row => row.isDefault).length, 1);
    const untouchedAfter = await addresses.findById(addressIds[2]);
    assert.equal(untouchedAfter.updatedAt.getTime(), untouchedBefore.updatedAt.getTime());
    await assert.rejects(deleteAddress.execute(addressIds[3], owners[1]), e => e.statusCode === 404);
    assert.ok(await addresses.findById(addressIds[3]));
    const deletes = await Promise.allSettled([
      deleteAddress.execute(addressIds[0], owners[1]),
      deleteAddress.execute(addressIds[0], owners[1]),
    ]);
    assert.equal(deletes.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(deletes.find(r => r.status === 'rejected').reason.statusCode, 404);
    assert.equal(await addresses.findById(addressIds[0]), null);
    const fresh = await createAddress.execute(owners[1], {
      type: 'shipping', label: 'New', recipientName: 'Fixture', phone: '123456789',
      addressLine1: 'Fixture', districtId, divisionId, country: 'Bangladesh', isDefault: true,
    });
    const remaining = await addresses.findMany({ userId: owners[1], type: 'shipping' });
    assert.deepEqual(remaining.filter(row => row.isDefault).map(row => row.id), [fresh.id]);
    const { AdminRegistrationRateLimitRepository } = require('../dist/modules/auth/repositories/admin-registration-rate-limit.repository');
    const { AdminRegistrationRateLimiterService } = require('../dist/modules/auth/application/admin-registration-rate-limiter.service');
    const otpLimiter = new AdminRegistrationRateLimiterService(new AdminRegistrationRateLimitRepository(executor), { t: key => key });
    await db.delete(schema.adminRegistrationRateLimitTable).where(eq(schema.adminRegistrationRateLimitTable.id, 'global'));
    try {
      const attempts = await Promise.allSettled(Array.from({ length: 4 }, () => db.transaction(async tx => {
        await otpLimiter.assertCanSendOtp(tx, 'en');
        await otpLimiter.recordOtpSent(tx);
      })));
      assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
      assert.ok(attempts.filter(result => result.status === 'rejected').every(result => result.reason.statusCode === 429));
    } finally {
      await db.delete(schema.adminRegistrationRateLimitTable).where(eq(schema.adminRegistrationRateLimitTable.id, 'global'));
    }
    console.log('OTP cooldown regression: first-use requests serialize on singleton row.');
    const { SubscriptionStripeWebhookEventRepository } = require('../dist/modules/subscription/repositories/subscription-stripe-webhook-event.repository');
    const events = new SubscriptionStripeWebhookEventRepository(executor);
    const eventId = 'evt_fixture_' + randomUUID();
    try {
      await assert.rejects(db.transaction(async tx => {
        assert.equal(await events.tryInsertEvent(eventId, 'invoice.paid', tx), true);
        throw new Error('simulated handler failure');
      }), /simulated handler failure/);
      assert.equal(await events.findByStripeEventId(eventId), null);
      const outcomes = await Promise.all(Array.from({ length: 6 }, () => db.transaction(
        tx => events.tryInsertEvent(eventId, 'invoice.paid', tx),
      )));
      assert.equal(outcomes.filter(Boolean).length, 1);
      assert.equal((await events.findByStripeEventId(eventId)).stripeEventId, eventId);
    } finally {
      await db.delete(schema.subscriptionStripeWebhookEventsTable).where(eq(schema.subscriptionStripeWebhookEventsTable.stripeEventId, eventId));
    }
    console.log('Webhook regression: rollback permits retry and concurrent event claims deduplicate.');
    console.log('Address mutation regression: owner lock compatibility, concurrent defaults and deletes, owner isolation and default replacement verified.');
    console.log('Domain quality regression: SQL order statistics, grouped spending, address pagination and ownership verified.');
    console.log('Platform database regression: atomic language creation, empty updates, analytics window, status policy, renamed product aggregation, decimal revenue and shop isolation verified.');
  } finally {
    await db.delete(schema.ordersTable).where(inArray(schema.ordersTable.id, orderRows.map(row => row.order.id)));
    await db.delete(schema.shopTable).where(inArray(schema.shopTable.id, shops));
    await db.delete(schema.userTable).where(inArray(schema.userTable.id, owners));
    await db.delete(schema.districtsTable).where(eq(schema.districtsTable.id, districtId));
    await db.delete(schema.divisionsTable).where(eq(schema.divisionsTable.id, divisionId));
    await db.delete(schema.languagesTable).where(eq(schema.languagesTable.code, code));
  }
}
