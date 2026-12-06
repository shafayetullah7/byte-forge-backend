import { ConflictException, Injectable } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  orderItemsTable,
  ordersTable,
  productsTable,
  shopTable,
  reviewReportsTable,
  reviewsTable,
  TNewReviewReport,
  TNewReview,
  TReviewReport,
  TReview,
} from '@/_db/drizzle/schema';
import { ReviewStatusEnum, type TReviewStatus } from '@/_db/drizzle/enum';
import { REVIEWABLE_ORDER_STATUSES } from '../domain/review-policy';
import { mapReviewRowToEntity } from './review.repository.mapper';
import type {
  CreateReviewInput,
  CreateReviewReportInput,
  ReviewListParams,
  ReviewPaginatedResult,
  ReviewWithAdminRelations,
  ReviewWithBuyerRelations,
  ReviewWithFeaturedRelations,
  ReviewWithPublicRelations,
} from './review.repository.types';
import type { Review } from '../domain/review.entity';
import { ReviewReadQueries } from './review-read.queries';

export type {
  CreateReviewInput,
  CreateReviewReportInput,
  ReviewListParams,
} from './review.repository.types';

@Injectable()
export class ReviewRepository {
  private readonly readQueries: ReviewReadQueries;

  constructor(private readonly db: DrizzleService) {
    this.readQueries = new ReviewReadQueries(db);
  }

  async getBuyerOrderItemForReview(userId: string, orderItemId: string) {
    return this.db.client.query.orderItemsTable
      .findFirst({
        where: eq(orderItemsTable.id, orderItemId),
        with: {
          order: true,
          product: {
            with: {
              thumbnail: true,
              translations: true,
            },
          },
        },
      })
      .then((item) => {
        if (!item || item.order.userId !== userId) return null;
        return item;
      });
  }

  async getReviewByOrderItemId(orderItemId: string): Promise<TReview | null> {
    const [review] = await this.db.client
      .select()
      .from(reviewsTable)
      .where(eq(reviewsTable.orderItemId, orderItemId))
      .limit(1);

    return review ?? null;
  }

  async findReviewEntityById(reviewId: string): Promise<Review | null> {
    const [review] = await this.db.client
      .select()
      .from(reviewsTable)
      .where(eq(reviewsTable.id, reviewId))
      .limit(1);

    return review ? mapReviewRowToEntity(review) : null;
  }

  async createVerifiedPurchaseReview(input: CreateReviewInput) {
    return this.db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          productId: orderItemsTable.productId,
          status: ordersTable.status,
        })
        .from(orderItemsTable)
        .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
        .where(
          and(
            eq(orderItemsTable.id, input.orderItemId),
            eq(ordersTable.userId, input.userId),
          ),
        )
        .for('share')
        .limit(1);

      if (!item) return { kind: 'NOT_FOUND' as const };
      if (!REVIEWABLE_ORDER_STATUSES.includes(item.status)) {
        return { kind: 'NOT_REVIEWABLE' as const };
      }

      const payload: TNewReview = {
        userId: input.userId,
        orderItemId: input.orderItemId,
        productId: item.productId,
        rating: input.rating,
        title: input.title?.trim() || null,
        comment: input.comment?.trim() || null,
        isVerifiedPurchase: true,
        status: ReviewStatusEnum.APPROVED,
      };

      const [review] = await tx
        .insert(reviewsTable)
        .values(payload)
        .onConflictDoNothing({ target: reviewsTable.orderItemId })
        .returning();

      return review
        ? { kind: 'CREATED' as const, review }
        : { kind: 'ALREADY_REVIEWED' as const };
    });
  }

  async getBuyerEligibility(userId: string, orderItemId: string) {
    const item = await this.getBuyerOrderItemForReview(userId, orderItemId);
    if (!item) {
      return {
        canReview: false,
        reason: 'ORDER_ITEM_NOT_FOUND',
        review: null,
        productId: null,
      };
    }

    const review = await this.getReviewByOrderItemId(orderItemId);
    if (review) {
      return {
        canReview: false,
        reason: 'ALREADY_REVIEWED',
        review,
        productId: item.productId,
      };
    }

    if (!REVIEWABLE_ORDER_STATUSES.includes(item.order.status)) {
      return {
        canReview: false,
        reason: 'ORDER_NOT_REVIEWABLE',
        review: null,
        productId: item.productId,
      };
    }

    return {
      canReview: true,
      reason: null,
      review: null,
      productId: item.productId,
    };
  }

  listBuyerReviews(
    userId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithBuyerRelations>> {
    return this.readQueries.listBuyerReviews(userId, params);
  }

  async getProductIdBySlug(slug: string) {
    const [product] = await this.db.client
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.slug, slug))
      .limit(1);

    return product?.id ?? null;
  }

  getProductReviewSummary(productId: string, publicOnly = true) {
    return this.readQueries.getProductReviewSummary(productId, publicOnly);
  }

  listProductReviews(
    productId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithPublicRelations>> {
    return this.readQueries.listProductReviews(productId, params);
  }

  async listPublicProductReviews(
    productId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithPublicRelations>> {
    return this.listProductReviews(productId, {
      ...params,
      status: ReviewStatusEnum.APPROVED,
      removedOnly: false,
    });
  }

  async assertSellerOwnsProduct(shopId: string, productId: string) {
    const [product] = await this.db.client
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(
        and(eq(productsTable.id, productId), eq(productsTable.shopId, shopId)),
      )
      .limit(1);

    return Boolean(product);
  }

  getShopReviewSummary(shopId: string) {
    return this.readQueries.getShopReviewSummary(shopId);
  }

  listPublicShopReviews(
    shopId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithPublicRelations>> {
    return this.readQueries.listPublicShopReviews(shopId, params);
  }

  async getReviewByIdForSeller(reviewId: string) {
    return this.db.client.query.reviewsTable.findFirst({
      where: eq(reviewsTable.id, reviewId),
      with: {
        product: true,
      },
    });
  }

  private async lockReview(reviewId: string, tx: DrizzleTx) {
    const [review] = await tx
      .select()
      .from(reviewsTable)
      .where(eq(reviewsTable.id, reviewId))
      .for('update');
    return review ?? null;
  }

  private async findOpenReport(
    reviewId: string,
    sellerId: string,
    tx: DrizzleTx,
  ) {
    const [report] = await tx
      .select()
      .from(reviewReportsTable)
      .where(
        and(
          eq(reviewReportsTable.reviewId, reviewId),
          eq(reviewReportsTable.reportedBySellerUserId, sellerId),
          eq(reviewReportsTable.status, 'OPEN'),
        ),
      )
      .orderBy(desc(reviewReportsTable.createdAt), desc(reviewReportsTable.id))
      .limit(1);
    return report ?? null;
  }

  async createReviewReport(input: CreateReviewReportInput) {
    return this.db.transaction(async (tx) => {
      const review = await this.lockReview(input.reviewId, tx);
      if (!review) return null;

      const [ownedProduct] = await tx
        .select({ id: productsTable.id })
        .from(productsTable)
        .innerJoin(shopTable, eq(productsTable.shopId, shopTable.id))
        .where(
          and(
            eq(productsTable.id, review.productId),
            eq(shopTable.ownerId, input.reportedBySellerUserId),
          ),
        )
        .for('share');
      if (!ownedProduct) return null;

      const existing = await this.findOpenReport(
        input.reviewId,
        input.reportedBySellerUserId,
        tx,
      );
      if (existing) return existing;

      const payload: TNewReviewReport = {
        reviewId: input.reviewId,
        reportedBySellerUserId: input.reportedBySellerUserId,
        reason: input.reason.trim(),
        details: input.details?.trim() || null,
        status: 'OPEN',
      };

      const [report] = await tx
        .insert(reviewReportsTable)
        .values(payload)
        .returning();
      return report;
    });
  }

  async listReviewReportsForReview(reviewId: string): Promise<TReviewReport[]> {
    return this.db.client
      .select()
      .from(reviewReportsTable)
      .where(eq(reviewReportsTable.reviewId, reviewId))
      .orderBy(desc(reviewReportsTable.createdAt));
  }

  listAdminReviews(
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithAdminRelations>> {
    return this.readQueries.listAdminReviews(params);
  }

  getReviewById(reviewId: string): Promise<ReviewWithAdminRelations | null> {
    return this.readQueries.getReviewById(reviewId);
  }

  async updateReviewStatus(reviewId: string, status: TReviewStatus) {
    const [review] = await this.db.client
      .update(reviewsTable)
      .set({ status })
      .where(eq(reviewsTable.id, reviewId))
      .returning();

    return review ?? null;
  }

  async setReviewFeatured(
    reviewId: string,
    adminId: string | null,
    featured: boolean,
  ) {
    return this.db.transaction(async (tx) => {
      const existing = await this.lockReview(reviewId, tx);
      if (!existing) return null;
      if (
        featured &&
        (existing.status !== ReviewStatusEnum.APPROVED ||
          existing.isRemovedByAdmin)
      ) {
        throw new ConflictException(
          'Only visible approved reviews can be featured',
        );
      }
      if (existing.isFeatured === featured) return existing;

      const [review] = await tx
        .update(reviewsTable)
        .set({
          isFeatured: featured,
          featuredAt: featured ? new Date() : null,
          featuredByAdminId: featured ? adminId : null,
        })
        .where(eq(reviewsTable.id, reviewId))
        .returning();
      return review ?? null;
    });
  }

  async setReviewRemovedByAdmin(
    reviewId: string,
    adminId: string | null,
    removed: boolean,
    removedReason?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const existing = await this.lockReview(reviewId, tx);
      if (!existing) return null;
      if (existing.isRemovedByAdmin === removed) return existing;

      const [review] = await tx
        .update(reviewsTable)
        .set({
          isRemovedByAdmin: removed,
          removedByAdminAt: removed ? new Date() : null,
          removedByAdminId: removed ? adminId : null,
          removedReason: removed ? removedReason?.trim() || null : null,
        })
        .where(eq(reviewsTable.id, reviewId))
        .returning();
      return review ?? null;
    });
  }

  async updateReviewReportStatus(
    reportId: string,
    status: 'OPEN' | 'RESOLVED' | 'DISMISSED',
    adminId: string,
  ) {
    return this.db.transaction(async (tx) => {
      const [initial] = await tx
        .select({ reviewId: reviewReportsTable.reviewId })
        .from(reviewReportsTable)
        .where(eq(reviewReportsTable.id, reportId));
      if (!initial || !(await this.lockReview(initial.reviewId, tx))) {
        return null;
      }
      const [existing] = await tx
        .select()
        .from(reviewReportsTable)
        .where(eq(reviewReportsTable.id, reportId))
        .for('update');
      if (!existing) return null;
      if (existing.status === status) return existing;

      if (status === 'OPEN') {
        const open = await this.findOpenReport(
          existing.reviewId,
          existing.reportedBySellerUserId,
          tx,
        );
        if (open && open.id !== reportId) {
          throw new ConflictException('Another report is already open');
        }
      }

      const [report] = await tx
        .update(reviewReportsTable)
        .set({
          status,
          resolvedAt: status === 'OPEN' ? null : new Date(),
          resolvedByAdminId: status === 'OPEN' ? null : adminId,
        })
        .where(eq(reviewReportsTable.id, reportId))
        .returning();
      return report ?? null;
    });
  }

  listFeaturedPublicReviews(
    limit = 10,
  ): Promise<ReviewWithFeaturedRelations[]> {
    return this.readQueries.listFeaturedPublicReviews(limit);
  }

  async getReviewStatusesForOrderItems(orderItemIds: string[]) {
    if (orderItemIds.length === 0) return new Map<string, TReview>();

    const rows = await this.db.client
      .select()
      .from(reviewsTable)
      .where(inArray(reviewsTable.orderItemId, orderItemIds));

    return new Map(rows.map((review) => [review.orderItemId, review]));
  }
}
