// Called only from verify-database-runtime.mjs after its disposable-DB guard.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function verifyCommerceRuntime(db, schema, require) {
  const { eq } = require('drizzle-orm');
  const { InventoryRepository } = require('../dist/modules/inventory/repositories/inventory.repository');
  const { InventoryCommandService } = require('../dist/modules/inventory/application/commands/inventory.command');
  const { SyncVariantProjectionService } = require('../dist/modules/inventory/application/services/sync-variant-projection.service');
  const { CatalogStockProjectionCommand } = require('../dist/modules/catalog/application/commands/catalog-stock-projection.command');
  const { OrderRepository } = require('../dist/modules/order/repositories/order.repository');
  const { PaymentRepository } = require('../dist/modules/payment/repositories/payment.repository');
  const { OrderPaymentService } = require('../dist/modules/payment/application/order-payment.service');
  const { CartRepository } = require('../dist/modules/cart/repositories/cart.repository');
  const executor = { client: db, getExecutor: (tx) => tx ?? db, transaction: (callback) => db.transaction(callback) };
  const { ReviewRepository } = require('../dist/modules/review/repositories/review.repository');
  const reviews = new ReviewRepository(executor);
  const inventory = new InventoryRepository(executor);
  const commands = new InventoryCommandService(
    inventory,
    new SyncVariantProjectionService(new CatalogStockProjectionCommand(executor)),
  );
  const orders = new OrderRepository(executor);
  const paymentRepository = new PaymentRepository(executor);
  const payments = new OrderPaymentService(paymentRepository);
  const carts = new CartRepository(executor);
  const userId = randomUUID(), shopId = randomUUID(), productId = randomUUID();
  const variantId = randomUUID(), cartId = randomUUID(), cartItemId = randomUUID();
  const groupId = randomUUID(), failedOrderId = randomUUID(), guestToken = randomUUID();
  const tag = 'ci-commerce-' + userId;
  const adminId = randomUUID(), bannerId = randomUUID(), foreignBannerId = randomUUID(), foreignUserId = randomUUID();
  const contestedMediaId = randomUUID();
  const checkoutDivisionId = randomUUID(), checkoutDistrictId = randomUUID();
  const item = { variantId, shopId, quantity: 3, productName: 'Fixture plant' };
  const readStock = async () => {
    const row = await inventory.findByVariantId(variantId);
    const [variant] = await db.select().from(schema.productVariantsTable)
      .where(eq(schema.productVariantsTable.id, variantId));
    assert.equal(variant.availableQuantity, row.quantity - row.reservedQuantity);
    return row;
  };
  const createOrder = async (tx, id, group) => orders.createNumberedOrder({
    id, userId, shopId,
    groupId: group, subtotal: '3.00', total: '3.00', paymentMethod: 'COD',
  }, { tx });
  try {
    await db.transaction(async (tx) => {
      await tx.insert(schema.userTable).values({
        id: userId, firstName: 'Commerce', lastName: 'Fixture', userName: tag,
      });
      await tx.insert(schema.shopTable).values({
        id: shopId, ownerId: userId, slug: tag, status: 'ACTIVE', isVerified: true,
      });
      await tx.insert(schema.productsTable).values({
        id: productId, shopId, slug: tag, productType: 'plant', status: 'ACTIVE',
      });
      await tx.insert(schema.productVariantsTable).values({
        id: variantId, productId, price: '1.00', isBase: true,
      });
      await commands.seedVariantStock({ variantId, shopId, userId, quantity: 5 }, tx);
      await tx.insert(schema.cartsTable).values({ id: cartId, guestToken });
      await tx.insert(schema.cartItemsTable).values({
        id: cartItemId, cartId, variantId, quantity: 3,
      });
    });
    assert.equal((await readStock()).quantity, 5);
    const rejectsConstraint = (promise, code) => assert.rejects(promise, error =>
      error?.code === code || error?.cause?.code === code);
    // Exercise physical constraints, independently of application validation.
    await rejectsConstraint(db.update(schema.inventoryTable).set({ quantity: -1 }).where(eq(schema.inventoryTable.variantId, variantId)), '23514');
    await rejectsConstraint(db.update(schema.inventoryTable).set({ reservedQuantity: -1 }).where(eq(schema.inventoryTable.variantId, variantId)), '23514');
    await rejectsConstraint(db.update(schema.inventoryTable).set({ reservedQuantity: 6 }).where(eq(schema.inventoryTable.variantId, variantId)), '23514');
    await rejectsConstraint(db.update(schema.inventoryTable).set({ lowStockThreshold: -1 }).where(eq(schema.inventoryTable.variantId, variantId)), '23514');
    await rejectsConstraint(db.insert(schema.inventoryTable).values({ variantId, shopId }), '23505');
    await rejectsConstraint(db.update(schema.cartItemsTable).set({ quantity: 0 }).where(eq(schema.cartItemsTable.id, cartItemId)), '23514');
    await rejectsConstraint(db.insert(schema.cartItemsTable).values({ cartId, variantId, quantity: 1 }), '23505');
    await rejectsConstraint(db.insert(schema.cartItemsTable).values({ cartId, variantId: randomUUID(), quantity: 1 }), '23503');
    assert.equal((await readStock()).quantity, 5);
    assert.equal((await readStock()).reservedQuantity, 0);
    console.log('Database constraint regression: invalid inventory and cart writes rejected.');
    assert.deepEqual(await carts.getCountForOwner({ guestToken }), { itemsCount: 1, totalQuantity: 3 });
    // Keep the old guest token deliberately to verify the owner predicate.
    await db.update(schema.cartsTable).set({ userId }).where(eq(schema.cartsTable.id, cartId));
    assert.deepEqual(await carts.getCountForOwner({ guestToken }), { itemsCount: 0, totalQuantity: 0 });
    assert.deepEqual(await carts.getCountForOwner({ userId }), { itemsCount: 1, totalQuantity: 3 });

    // Failure after every checkout write must roll back the entire transaction.
    await assert.rejects(db.transaction(async (tx) => {
      await commands.reserveForOrder([item], failedOrderId, userId, tx);
      await orders.createOrderGroup({ id: groupId, userId, totalAmount: '3.00' }, { tx });
      await createOrder(tx, failedOrderId, groupId);
      await orders.createOrderItems([{
        orderId: failedOrderId, variantId, productId, productName: item.productName,
        quantity: 3, unitPrice: '1.00', subtotal: '3.00',
      }], { tx });
      await payments.createPending(failedOrderId, '3.00', 'COD', tx);
      await carts.deleteCartItemsByIds([cartItemId], { tx });
      throw Error('intentional checkout rollback');
    }), /intentional checkout rollback/);
    const rolledBack = await readStock();
    assert.equal(rolledBack.reservedQuantity, 0);
    assert.equal(await paymentRepository.findByOrderId(failedOrderId), null);
    assert.equal(await orders.getOrderById(failedOrderId), undefined);
    assert.equal(await db.transaction(tx => orders.findCheckoutGroup(groupId, userId, tx)), undefined);
    assert.deepEqual(await db.transaction(tx => inventory.findOrderMovements(rolledBack.id, failedOrderId, tx)), []);
    assert.deepEqual(await carts.getCountForOwner({ userId }), { itemsCount: 1, totalQuantity: 3 });

    // Two independent transactions compete for five units. Only one can reserve three.
    const ids = [randomUUID(), randomUUID()];
    const attempts = await Promise.allSettled(ids.map(id => db.transaction(async (tx) => {
      await commands.reserveForOrder([item], id, userId, tx);
      const order = await createOrder(tx, id, null);
      await payments.createPending(id, order.total, 'COD', tx);
      return id;
    })));
    const success = attempts.filter(result => result.status === 'fulfilled');
    const failure = attempts.filter(result => result.status === 'rejected');
    assert.equal(success.length, 1);
    assert.equal(failure.length, 1);
    assert.match(String(failure[0].reason), /Insufficient stock/);
    const winner = success[0].value;
    assert.equal((await readStock()).reservedQuantity, 3);
    await db.transaction(tx => commands.reserveForOrder([item], winner, userId, tx));
    assert.equal((await readStock()).reservedQuantity, 3);
    await db.transaction(async tx => {
      const order = await orders.getOrderByIdAndUserId(winner, userId, { tx, lock: true });
      const previous = order.paymentStatus;
      order.cancelByBuyer('CI cancellation');
      order.paymentStatus = await payments.synchronize(order, previous, 'cancel', tx);
      await orders.save(order, { tx });
      await commands.releaseOrderReservation([item], winner, userId, tx);
    });
    await db.transaction(tx => commands.releaseOrderReservation([item], winner, userId, tx));
    assert.equal((await readStock()).reservedQuantity, 0);
    assert.equal((await paymentRepository.findByOrderId(winner)).status, 'FAILED');
    assert.equal((await orders.getOrderById(winner)).status, 'CANCELLED');

    // Allocate order numbers concurrently without a shared inventory lock.
    const allocations = await Promise.allSettled(Array.from({ length: 3 }, () =>
      db.transaction(tx => createOrder(tx, randomUUID(), null)),
    ));
    // Await every worker before cleanup, including when a worker fails.
    const numbered = allocations.map(result => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    assert.equal(new Set(numbered.map(order => order.orderNumber)).size, 3);

    const fulfilled = numbered[0].id;
    await db.transaction(async tx => {
      await commands.reserveForOrder([item], fulfilled, userId, tx);
      await payments.createPending(fulfilled, '3.00', 'COD', tx);
      await commands.fulfillOrder([item], fulfilled, userId, tx);
    });
    await db.transaction(tx => commands.fulfillOrder([item], fulfilled, userId, tx));
    const finalStock = await readStock();
    assert.equal(finalStock.quantity, 2);
    assert.equal(finalStock.reservedQuantity, 0);
    await db.transaction(async tx => {
      const order = await orders.getOrderByIdAndUserId(fulfilled, userId, { tx, lock: true });
      order.paymentStatus = await payments.synchronize(order, order.paymentStatus, 'complete', tx);
      await orders.save(order, { tx });
    });
    const settled = await paymentRepository.findRowByOrderId(fulfilled);
    assert.equal(settled.status, 'COMPLETED');
    assert.equal(settled.amount, '3.00');
    await rejectsConstraint(db.insert(schema.paymentTable).values({ orderId: fulfilled, amount: '3.00', method: 'COD' }), '23505');
    assert.ok(settled.paidAt instanceof Date);
    assert.equal((await orders.getOrderById(fulfilled)).paymentStatus, settled.status);
    // Review creation and reports share the real commerce fixtures.
    const reviewItemId = randomUUID();
    await db.transaction(async tx => {
      await tx.update(schema.ordersTable).set({ status: 'DELIVERED' }).where(eq(schema.ordersTable.id, fulfilled));
      await orders.createOrderItems([{
        id: reviewItemId, orderId: fulfilled, variantId, productId,
        productName: item.productName, quantity: 3, unitPrice: '1.00', subtotal: '3.00',
      }], { tx });
    });
    const reviewInput = { userId, orderItemId: reviewItemId, rating: 5 };
    assert.equal((await reviews.createVerifiedPurchaseReview({ ...reviewInput, userId: randomUUID() })).kind, 'NOT_FOUND');
    const createdReviews = await Promise.allSettled(Array.from({ length: 4 }, () =>
      reviews.createVerifiedPurchaseReview(reviewInput),
    ));
    const outcomes = createdReviews.map(result => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    assert.equal(outcomes.filter(result => result.kind === 'CREATED').length, 1);
    assert.equal(outcomes.filter(result => result.kind === 'ALREADY_REVIEWED').length, 3);
    const review = outcomes.find(result => result.kind === 'CREATED').review;
    await rejectsConstraint(db.update(schema.reviewsTable).set({ rating: 6 }).where(eq(schema.reviewsTable.id, review.id)), '23514');
    await rejectsConstraint(db.insert(schema.reviewsTable).values({ userId, orderItemId: reviewItemId, productId, rating: 4 }), '23505');
    const reportInput = { reviewId: review.id, reportedBySellerUserId: userId, reason: 'Fixture report' };
    assert.equal(await reviews.createReviewReport({ ...reportInput, reportedBySellerUserId: randomUUID() }), null);
    const reportAttempts = await Promise.allSettled(Array.from({ length: 4 }, () =>
      reviews.createReviewReport(reportInput),
    ));
    const reports = reportAttempts.map(result => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    assert.ok(reports.every(report => report && report.id === reports[0].id));
    assert.equal((await reviews.listReviewReportsForReview(review.id)).length, 1);
    assert.equal((await reviews.getProductReviewSummary(productId)).total, 1);
    await db.update(schema.reviewsTable).set({ status: 'REJECTED', isFeatured: true }).where(eq(schema.reviewsTable.id, review.id));
    assert.equal((await reviews.getProductReviewSummary(productId)).total, 0);
    assert.equal((await reviews.listPublicProductReviews(productId)).data.length, 0);
    assert.ok(!(await reviews.listFeaturedPublicReviews(100)).some(row => row.id === review.id));
    console.log('Review database regression: buyer ownership, concurrent review/report submissions and public visibility verified.');
    const { ArticleRepository } = require('../dist/modules/content/repositories/article.repository');
    const { CreateArticleCommand } = require('../dist/modules/content/application/commands/create-article.command');
    const { UpdateArticleCommand } = require('../dist/modules/content/application/commands/update-article.command');
    const { SubmitArticleCommand } = require('../dist/modules/content/application/commands/submit-article.command');
    const { ContentMediaService } = require('../dist/modules/content/application/services/content-media.service');
    const { MediaRepository } = require('../dist/modules/media/repositories/media.repository');
    const articles = new ArticleRepository(executor);
    const mediaRepository = new MediaRepository(executor);
    const { MediaReferenceService } = require('../dist/modules/media/application/media-reference.service');
    const contentMedia = new ContentMediaService(new MediaReferenceService(mediaRepository));
    const createArticle = new CreateArticleCommand(articles, executor, contentMedia);
    const updateArticle = new UpdateArticleCommand(articles, executor, contentMedia);
    const submitArticle = new SubmitArticleCommand(articles, executor);
    const articleInput = {
      translations: {
        en: { title: 'Fixture title', excerpt: 'Excerpt', body: 'Body' },
        bn: { title: 'Bengali fixture', excerpt: 'Excerpt', body: 'Body' },
      },
    };
    const articleAttempts = await Promise.allSettled(Array.from({ length: 3 }, () =>
      createArticle.execute(shopId, articleInput),
    ));
    const createdArticles = articleAttempts.map(result => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    assert.equal(new Set(createdArticles.map(row => row.slug)).size, 3);
    const article = createdArticles[0];
    const editedArticle = await updateArticle.execute(shopId, article.id, {
      translations: { en: { title: 'Updated title', excerpt: 'Excerpt', body: 'Body' } },
    });
    assert.equal(editedArticle.translations.en.title, 'Updated title');
    assert.deepEqual(editedArticle.translations.bn, article.translations.bn);
    const submittedArticle = await submitArticle.execute(shopId, article.id, 'ACTIVE');
    assert.equal(submittedArticle.moderationStatus, 'PENDING');
    await assert.rejects(updateArticle.execute(shopId, article.id, { category: 'Changed' }), /cannot be edited/);
    console.log('Article database regression: unique concurrent slugs, partial language updates and moderation state guards verified.');
    const { CampaignRepository } = require('../dist/modules/content/repositories/campaign.repository');
    const { CreateCampaignCommand } = require('../dist/modules/content/application/commands/create-campaign.command');
    const { UpdateCampaignCommand } = require('../dist/modules/content/application/commands/update-campaign.command');
    const { SubmitCampaignCommand } = require('../dist/modules/content/application/commands/submit-campaign.command');
    const { ArchiveCampaignCommand } = require('../dist/modules/content/application/commands/archive-campaign.command');
    const { DeleteCampaignCommand } = require('../dist/modules/content/application/commands/delete-campaign.command');
    const campaigns = new CampaignRepository(executor);
    const createCampaign = new CreateCampaignCommand(campaigns, executor, contentMedia);
    const updateCampaign = new UpdateCampaignCommand(campaigns, executor, contentMedia);
    const submitCampaign = new SubmitCampaignCommand(campaigns, executor);
    const archiveCampaign = new ArchiveCampaignCommand(campaigns, executor);
    const deleteCampaign = new DeleteCampaignCommand(campaigns, executor, contentMedia);
    await db.insert(schema.adminTable).values({ id: adminId, firstName: 'Content', lastName: 'Fixture', userName: tag });
    await db.insert(schema.userTable).values({ id: foreignUserId, firstName: 'Foreign', lastName: 'Fixture', userName: 'ci-foreign-' + foreignUserId });
    await db.insert(schema.mediaTable).values([bannerId, foreignBannerId, contestedMediaId].map(id => ({
      id, fileName: id + '.png', mimeType: 'image/png', size: 100, url: 'https://example.invalid/' + id,
    })));
    await db.insert(schema.userUploadMediaTable).values([
      { userId, mediaId: bannerId }, { userId: foreignUserId, mediaId: foreignBannerId },
      { userId, mediaId: contestedMediaId },
    ]);
    const { MediaService } = require('../dist/modules/media/application/media.service');
    const mediaService = new MediaService(
      { deleteFile: async () => { throw new Error('Unexpected Cloudinary delete'); } },
      mediaRepository, executor, { error: () => {} },
    );
    const owner = { user: { id: userId } };
    const unused = { userId, used: false, mediaIds: [bannerId] };
    const used = { ...unused, used: true };
    assert.equal((await mediaRepository.findUserMedia(unused)).length, 1);
    assert.equal((await mediaService.getUserMedia(unused)).length, 1);
    assert.equal((await mediaRepository.findUserMedia(used)).length, 0);
    assert.equal((await mediaService.getUserMedia(used)).length, 0);
    assert.deepEqual(await mediaRepository.findUserMedia({ userId, mediaIds: [] }), []);
    assert.deepEqual(await mediaService.getUserMedia({ userId, mediaIds: [] }), []);
    await assert.rejects(mediaService.deleteMedia(foreignBannerId, owner), error => error.getStatus() === 404);
    const readUses = async id => {
      const [media] = await db.select().from(schema.mediaTable).where(eq(schema.mediaTable.id, id));
      return media.usesCount;
    };
    const campaignInput = {
      type: 'DISCOUNT', startDate: '2030-01-01T00:00:00Z',
      endDate: '2030-02-01T00:00:00Z', productIds: [productId],
      translations: { en: { title: 'Fixture campaign' }, bn: { title: 'Bengali campaign' } },
    };
    const createdCampaigns = await Promise.all(Array.from({ length: 3 }, () =>
      createCampaign.execute(shopId, campaignInput),
    ));
    assert.equal(new Set(createdCampaigns.map(row => row.slug)).size, 3);
    const campaign = createdCampaigns[0];
    const competingCampaign = createdCampaigns[1];
    // Both operations acquire the same media row lock. Either winner is valid,
    // but deletion and attachment must not both succeed.
    const [attachment, deletion] = await Promise.allSettled([
      updateCampaign.execute(shopId, competingCampaign.id, { bannerId: contestedMediaId }),
      mediaService.deleteMedia(contestedMediaId, owner),
    ]);
    assert.notEqual(attachment.status, deletion.status);
    if (attachment.status === 'fulfilled') {
      assert.equal(deletion.reason.getStatus(), 403);
      assert.equal(await readUses(contestedMediaId), 1);
      assert.equal((await campaigns.findByIdForShop(shopId, competingCampaign.id)).bannerId, contestedMediaId);
      await updateCampaign.execute(shopId, competingCampaign.id, { bannerId: null });
      assert.equal(await readUses(contestedMediaId), 0);
      await mediaService.deleteMedia(contestedMediaId, owner);
    } else {
      assert.equal(attachment.reason.getStatus(), 404);
      assert.equal((await campaigns.findByIdForShop(shopId, competingCampaign.id)).bannerId, null);
    }
    assert.equal(await mediaRepository.findMediaDetailsById(contestedMediaId), null);
    assert.equal(await campaigns.findApprovedByShopSlug(shopId, campaign.slug), undefined);
    assert.equal((await campaigns.listApprovedByShopId(shopId)).length, 0);
    await updateCampaign.execute(shopId, campaign.id, { bannerId });
    assert.equal(await readUses(bannerId), 1);
    await updateCampaign.execute(shopId, competingCampaign.id, { bannerId });
    assert.equal(await readUses(bannerId), 2);
    await updateCampaign.execute(shopId, competingCampaign.id, { bannerId: null });
    assert.equal(await readUses(bannerId), 1);
    await updateCampaign.execute(shopId, campaign.id, { bannerId });
    assert.equal(await readUses(bannerId), 1);
    await assert.rejects(updateCampaign.execute(shopId, campaign.id, { bannerId: foreignBannerId }), /does not belong/);
    assert.equal(await readUses(foreignBannerId), 0);
    assert.equal((await campaigns.findByIdForShop(shopId, campaign.id)).bannerId, bannerId);
    assert.equal((await mediaRepository.findUserMedia(used)).length, 1);
    assert.equal((await mediaService.getUserMedia(used)).length, 1);
    assert.equal((await mediaRepository.findUserMedia(unused)).length, 0);
    assert.equal((await mediaService.getUserMedia(unused)).length, 0);
    await db.transaction(tx => mediaService.useMedia({ mediaIds: [], userId, validMimeTypes: ['image/png'] }, tx));
    assert.equal(await readUses(bannerId), 1);
    await assert.rejects(mediaService.deleteMedia(bannerId, owner), error => error.getStatus() === 403);
    const editedCampaign = await updateCampaign.execute(shopId, campaign.id, {
      translations: { en: { title: 'Updated campaign' } },
    });
    assert.equal(editedCampaign.translations.en.title, 'Updated campaign');
    assert.deepEqual(editedCampaign.translations.bn, campaign.translations.bn);
    assert.deepEqual(editedCampaign.productIds, [productId]);
    await assert.rejects(updateCampaign.execute(shopId, campaign.id, {
      startDate: '2030-03-01T00:00:00Z',
    }), /End date must be after start date/);
    await assert.rejects(updateCampaign.execute(shopId, campaign.id, {
      productIds: [randomUUID()],
    }), /products are invalid or not active/);
    const submissions = await Promise.allSettled([
      submitCampaign.execute(shopId, campaign.id, 'ACTIVE'),
      submitCampaign.execute(shopId, campaign.id, 'ACTIVE'),
    ]);
    assert.equal(submissions.filter(result => result.status === 'fulfilled').length, 1);
    assert.match(String(submissions.find(result => result.status === 'rejected').reason), /cannot be submitted/);
    await assert.rejects(updateCampaign.execute(shopId, campaign.id, { discountPercent: 10 }), /cannot be edited/);
    const { ApproveCampaignCommand } = require('../dist/modules/content/application/commands/approve-campaign.command');
    const { RejectCampaignCommand } = require('../dist/modules/content/application/commands/reject-campaign.command');
    const { GetAdminCampaignQuery } = require('../dist/modules/content/application/queries/get-admin-campaign.query');
    const adminCampaignQuery = new GetAdminCampaignQuery(campaigns);
    const approveCampaign = new ApproveCampaignCommand(campaigns, adminCampaignQuery, executor);
    const rejectCampaign = new RejectCampaignCommand(campaigns, adminCampaignQuery, executor);
    assert.equal(await campaigns.findApprovedByShopSlug(shopId, campaign.slug), undefined);
    const decisions = await Promise.allSettled([
      approveCampaign.execute(campaign.id, adminId),
      rejectCampaign.execute(campaign.id, adminId, { reason: 'Fixture rejection' }),
    ]);
    assert.equal(decisions.filter(result => result.status === 'fulfilled').length, 1);
    assert.match(String(decisions.find(result => result.status === 'rejected').reason), /Only pending campaigns/);
    const moderation = await campaigns.findByIdForShop(shopId, campaign.id);
    if (moderation.moderationStatus === 'REJECTED') {
      assert.equal(await campaigns.findApprovedByShopSlug(shopId, campaign.slug), undefined);
      await submitCampaign.execute(shopId, campaign.id, 'ACTIVE');
      await approveCampaign.execute(campaign.id, adminId);
    }
    assert.equal((await campaigns.findApprovedByShopSlug(shopId, campaign.slug)).id, campaign.id);
    assert.equal((await campaigns.listApprovedByShopId(shopId)).length, 1);
    await assert.rejects(deleteCampaign.execute(shopId, campaign.id), /Approved campaigns cannot be deleted/);
    const archivedCampaign = await archiveCampaign.execute(shopId, campaign.id);
    assert.equal(archivedCampaign.moderationStatus, 'ARCHIVED');
    assert.equal(await campaigns.findApprovedByShopSlug(shopId, campaign.slug), undefined);
    assert.equal((await campaigns.listApprovedByShopId(shopId)).length, 0);
    await deleteCampaign.execute(shopId, campaign.id);
    assert.equal(await readUses(bannerId), 0);
    await mediaService.deleteMedia(bannerId, owner);
    assert.equal(await mediaRepository.findMediaDetailsById(bannerId), null);
    console.log('Media database regression: used filters, empty selections, deletion ownership and usage guards verified.');
    assert.equal(await campaigns.findByIdForShop(shopId, campaign.id), undefined);
    const { ApproveArticleCommand } = require('../dist/modules/content/application/commands/approve-article.command');
    const { GetAdminArticleQuery } = require('../dist/modules/content/application/queries/get-admin-article.query');
    const { ArchiveArticleCommand } = require('../dist/modules/content/application/commands/archive-article.command');
    const approveArticle = new ApproveArticleCommand(articles, new GetAdminArticleQuery(articles), executor);
    const archiveArticle = new ArchiveArticleCommand(articles, executor);
    assert.equal(await articles.findApprovedByShopSlug(shopId, article.slug), undefined);
    await approveArticle.execute(article.id, adminId);
    assert.equal((await articles.findApprovedByShopSlug(shopId, article.slug)).id, article.id);
    assert.equal((await archiveArticle.execute(shopId, article.id)).moderationStatus, 'ARCHIVED');
    assert.equal(await articles.findApprovedByShopSlug(shopId, article.slug), undefined);
    console.log('Campaign database regression: concurrent creation/submission, partial translations, date and product validation, archive and delete verified.');
    const { GetStockMovementsService } = require('../dist/modules/inventory/application/services/get-stock-movements.service');
    const { CatalogInventoryQuery } = require('../dist/modules/catalog/application/queries/catalog-inventory.query');
    const movements = new GetStockMovementsService(executor, new CatalogInventoryQuery(executor));
    const secondVariantId = randomUUID();
    await db.transaction(async tx => {
      await tx.insert(schema.productVariantsTable).values({
        id: secondVariantId, productId, price: '2.00', isBase: false,
      });
      await commands.seedVariantStock({ variantId: secondVariantId, shopId, userId, quantity: 2 }, tx);
    });
    const allMovements = await movements.execute(shopId, productId, {}, 1, 100);
    const selectedMovements = await movements.execute(shopId, productId, { variantId: secondVariantId }, 1, 100);
    assert.equal(selectedMovements.meta.total, 1);
    assert.equal(selectedMovements.movements.length, 1);
    assert.equal(selectedMovements.movements[0].variantId, secondVariantId);
    assert.ok(allMovements.meta.total > selectedMovements.meta.total);
    assert.deepEqual(await movements.execute(randomUUID(), productId, {}, 1, 20), { movements: [], meta: { total: 0, page: 1, limit: 20, pages: 0 } });
    assert.deepEqual(await movements.execute(shopId, productId, { variantId: randomUUID() }, 1, 20), { movements: [], meta: { total: 0, page: 1, limit: 20, pages: 0 } });
    const { PlantAiUsageRepository } = require('../dist/modules/catalog/repositories/plant-ai-usage.repository');
    const aiUsage = new PlantAiUsageRepository(executor);
    const usageDate = '2026-01-01';
    const slots = await Promise.all(Array.from({ length: 8 }, () => aiUsage.reserveDailySlot(shopId, usageDate, 3)));
    assert.deepEqual(slots.filter(value => value !== null).sort(), [1, 2, 3]);
    assert.equal(await aiUsage.reserveDailySlot(shopId, usageDate, 3), null);
    const [usage] = await db.select().from(schema.plantAiUsageTable).where(eq(schema.plantAiUsageTable.shopId, shopId));
    assert.equal(usage.requestCount, 3);
    await db.delete(schema.plantAiUsageTable).where(eq(schema.plantAiUsageTable.shopId, shopId));
    console.log('AI quota regression: concurrent reservations stop at the configured cap.');

    // Exercise the actual checkout application command, not a reproduction of
    // its database writes. The original unselected cart line must survive.
    const { PlaceOrderCommand } = require('../dist/modules/order/application/commands/place-order.command');
    const { CancelBuyerOrderCommand } = require('../dist/modules/order/application/commands/cancel-buyer-order.command');
    const { CalculatePriceBreakdownQuery } = require('../dist/modules/order/application/queries/calculate-price-breakdown.query');
    const { checkoutGroupId } = require('../dist/modules/order/application/utils/checkout-group-id');
    const { OrderCartIntegration } = require('../dist/libs/integrations/order/order-cart.integration');
    const { CartQueryService } = require('../dist/modules/cart/application/queries/cart.query');
    const { CartCommandService } = require('../dist/modules/cart/application/commands/cart.command');
    const { UserQueryService } = require('../dist/modules/user/application/queries/user.query');
    const { UserAddressRepository } = require('../dist/modules/user/repositories/user-address.repository');
    const { PaymentQueryService } = require('../dist/modules/payment/application/queries/payment.query');
    const { PaymentMethodRepository } = require('../dist/modules/payment/repositories/payment-method.repository');
    const { CheckSellerSubscriptionQuery } = require('../dist/modules/subscription/application/queries/check-seller-subscription.query');
    const { ShopSubscriptionRepository } = require('../dist/modules/subscription/repositories/shop-subscription.repository');
    const integration = new OrderCartIntegration(new CartQueryService(carts), new CartCommandService(carts));
    const userQueries = new UserQueryService({}, new UserAddressRepository(executor));
    const paymentQueries = new PaymentQueryService(new PaymentMethodRepository(executor));
    const entitlement = new CheckSellerSubscriptionQuery(new ShopSubscriptionRepository(executor), executor);
    const emitted = [];
    const events = { emit: (name, event) => { emitted.push({ name, event }); return true; } };
    const checkout = new PlaceOrderCommand(integration, userQueries, orders, executor, paymentQueries, commands, events, entitlement, { t: key => key }, payments);
    const preview = new CalculatePriceBreakdownQuery(integration, userQueries, orders);
    const cancel = new CancelBuyerOrderCommand(executor, orders, commands, events, payments);
    const addressId = randomUUID(), selectedId = randomUUID();
    const locationCode = 'x-' + randomUUID().slice(0, 8);
    await db.transaction(async tx => {
      await tx.insert(schema.divisionsTable).values({ id: checkoutDivisionId, code: locationCode });
      await tx.insert(schema.districtsTable).values({ id: checkoutDistrictId, divisionId: checkoutDivisionId, code: locationCode });
      await tx.insert(schema.districtTranslationsTable).values({ districtId: checkoutDistrictId, locale: 'en', name: 'Checkout district' });
      await tx.insert(schema.userAddressesTable).values({
        id: addressId, userId, districtId: checkoutDistrictId, divisionId: checkoutDivisionId,
        label: 'Fixture', recipientName: 'Fixture buyer', phone: '01700000000', addressLine1: 'Fixture address',
      });
      await tx.insert(schema.shopShippingRatesTable).values({ shopId, districtId: checkoutDistrictId, cost: '1.23' });
      await tx.insert(schema.cartItemsTable).values({ id: selectedId, cartId, variantId: secondVariantId, quantity: 1 });
      await tx.insert(schema.paymentMethodsTable).values({
        key: 'COD', displayName: 'Cash on delivery', status: 'ACTIVE',
      }).onConflictDoUpdate({ target: schema.paymentMethodsTable.key, set: { status: 'ACTIVE' } });
    });
    const params = { cartId, userId, addressId, itemIds: [selectedId], paymentMethod: 'COD' };
    const group = checkoutGroupId(params);
    assert.equal((await entitlement.execute(shopId)).active, false);
    await assert.rejects(checkout.execute(params), error => error.statusCode === 400 && error.errorCode === 'SHOP_UNAVAILABLE');
    assert.equal(await db.transaction(tx => orders.findCheckoutGroup(group, userId, tx)), undefined);
    assert.equal((await inventory.findByVariantId(secondVariantId)).reservedQuantity, 0);
    assert.equal(emitted.length, 0);
    await db.insert(schema.shopSubscriptionsTable).values({
      shopId, status: 'ACTIVE', billingProvider: 'ADMIN', currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    const quote = await preview.executeByCartId(cartId, addressId, [selectedId]);
    assert.equal(quote.total, '3.23');
    const simultaneous = await Promise.all(Array.from({ length: 4 }, () => checkout.execute(params)));
    const placed = simultaneous[0];
    for (const result of simultaneous) {
      assert.equal(result.orderGroupId, placed.orderGroupId);
      assert.deepEqual(result.orderNumbers, placed.orderNumbers);
      assert.equal(result.totalAmount, placed.totalAmount);
    }
    assert.equal(placed.orderGroupId, group);
    assert.equal(placed.totalAmount, quote.total);
    assert.equal(placed.orders.length, 1);
    const placedId = placed.orders[0].orderId;
    const saved = await orders.getOrderById(placedId);
    assert.equal(saved.status, 'PENDING_PAYMENT');
    assert.equal(saved.total, quote.total);
    assert.equal((await paymentRepository.findByOrderId(placedId)).status, 'PENDING');
    assert.equal((await inventory.findByVariantId(secondVariantId)).reservedQuantity, 1);
    assert.deepEqual(await carts.getCountForOwner({ userId }), { itemsCount: 1, totalQuantity: 3 });
    assert.equal(emitted.length, 1);
    const replayed = await checkout.execute(params);
    assert.equal(replayed.orderGroupId, placed.orderGroupId);
    assert.deepEqual(replayed.orderNumbers, placed.orderNumbers);
    assert.equal(replayed.totalAmount, placed.totalAmount);
    assert.equal((await inventory.findByVariantId(secondVariantId)).reservedQuantity, 1);
    assert.equal(emitted.length, 1);
    await assert.rejects(cancel.execute(foreignUserId, placedId), error => error.getStatus() === 404);
    await Promise.all(Array.from({ length: 4 }, () => cancel.execute(userId, placedId, 'Fixture cancellation')));
    assert.equal((await orders.getOrderById(placedId)).status, 'CANCELLED');
    assert.equal((await paymentRepository.findByOrderId(placedId)).status, 'FAILED');
    assert.equal((await inventory.findByVariantId(secondVariantId)).reservedQuantity, 0);
    assert.equal((await inventory.findByVariantId(secondVariantId)).quantity, 2);
    await cancel.execute(userId, placedId, 'Repeated cancellation');
    assert.equal(emitted.length, 2);
    const { CatalogQueryService } = require('../dist/modules/catalog/application/queries/catalog.query');
    const { ProductRepository } = require('../dist/modules/catalog/repositories/product.repository');
    const { mapSellerOrderResponse } = require('../dist/modules/order/application/commands/seller-order-command.helpers');
    // Refuse access to the pool outside the active transaction. This models
    // a saturated pool without introducing a timing-dependent deadlock test.
    await db.transaction(async tx => {
      const scoped = {
        get client() { throw new Error('Unexpected independent pool acquisition'); },
        getExecutor: supplied => { assert.equal(supplied, tx); return tx; },
      };
      const catalog = new CatalogQueryService(new ProductRepository(scoped));
      const subscription = new CheckSellerSubscriptionQuery(new ShopSubscriptionRepository(scoped), scoped);
      const detail = await orders.getSellerOrderDetail(placedId, shopId, tx);
      const mapped = await mapSellerOrderResponse(detail, { id: shopId, status: 'ACTIVE', ownerId: userId, translations: [] }, 'en', catalog, subscription, tx);
      assert.equal(mapped.id, placedId);
      assert.equal(mapped.items.length, 1);
      assert.equal(mapped.status, 'CANCELLED');
    });
    console.log('Concurrency regression: parallel checkout and cancellation converge; seller response reads reuse mutation transaction.');
    await db.update(schema.shopSubscriptionsTable).set({ currentPeriodEnd: new Date(Date.now() - 1000) })
      .where(eq(schema.shopSubscriptionsTable.shopId, shopId));
    assert.equal((await entitlement.execute(shopId)).active, false);
    console.log('Business workflow regression: actual checkout preview, entitlement gate, persistence, selected cart removal, replay, ownership and cancellation verified.');
    console.log('Inventory access regression: shop and variant scoping, filtered totals verified.');
    console.log('Commerce database regression: checkout rollback, competing reservations, stock projection, cancellation, COD settlement, order numbering and guest-cart counts verified.');
  } finally {
    // Orders reference variants restrictively; delete them before the shop.
    await db.delete(schema.ordersTable).where(eq(schema.ordersTable.userId, userId));
    await db.delete(schema.orderGroupsTable).where(eq(schema.orderGroupsTable.userId, userId));
    await db.delete(schema.cartsTable).where(eq(schema.cartsTable.id, cartId));
    await db.delete(schema.shopTable).where(eq(schema.shopTable.id, shopId));
    await db.delete(schema.userTable).where(eq(schema.userTable.id, userId));
    await db.delete(schema.userTable).where(eq(schema.userTable.id, foreignUserId));
    await db.delete(schema.districtsTable).where(eq(schema.districtsTable.id, checkoutDistrictId));
    await db.delete(schema.divisionsTable).where(eq(schema.divisionsTable.id, checkoutDivisionId));
    await db.delete(schema.mediaTable).where(eq(schema.mediaTable.id, bannerId));
    await db.delete(schema.mediaTable).where(eq(schema.mediaTable.id, foreignBannerId));
    await db.delete(schema.mediaTable).where(eq(schema.mediaTable.id, contestedMediaId));
    await db.delete(schema.adminTable).where(eq(schema.adminTable.id, adminId));
  }
}
