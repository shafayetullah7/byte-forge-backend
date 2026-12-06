import { and, asc, count, desc, eq, inArray, SQL, sql } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  productsTable,
  reviewReportsTable,
  reviewImagesTable,
  reviewsTable,
} from '@/_db/drizzle/schema';
import { ReviewStatusEnum } from '@/_db/drizzle/enum';
import type {
  ReviewListParams,
  ReviewPaginatedResult,
  ReviewWithAdminRelations,
  ReviewWithBuyerRelations,
  ReviewWithFeaturedRelations,
  ReviewWithPublicRelations,
} from './review.repository.types';

/** Read models and rating aggregates; no review or report mutations. */
export class ReviewReadQueries {
  constructor(private readonly db: DrizzleService) {}

  async listBuyerReviews(
    userId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithBuyerRelations>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [eq(reviewsTable.userId, userId)];

    if (params.status) conditions.push(eq(reviewsTable.status, params.status));
    if (params.rating) conditions.push(eq(reviewsTable.rating, params.rating));

    const where = and(...conditions);

    const [totalRow] = await this.db.client
      .select({ value: count() })
      .from(reviewsTable)
      .where(where);

    const data: ReviewWithBuyerRelations[] =
      await this.db.client.query.reviewsTable.findMany({
        where,
        limit,
        offset,
        orderBy: [desc(reviewsTable.createdAt), desc(reviewsTable.id)],
        with: {
          product: {
            with: {
              thumbnail: true,
              translations: true,
            },
          },
          images: {
            orderBy: asc(reviewImagesTable.displayOrder),
            with: {
              media: true,
            },
          },
        },
      });

    return {
      data,
      meta: {
        page,
        limit,
        total: totalRow?.value ?? 0,
        pages: Math.ceil((totalRow?.value ?? 0) / limit),
      },
    };
  }

  async getProductReviewSummary(productId: string, publicOnly = true) {
    const conditions: SQL[] = [eq(reviewsTable.productId, productId)];
    if (publicOnly) {
      conditions.push(eq(reviewsTable.isRemovedByAdmin, false));
      conditions.push(eq(reviewsTable.status, ReviewStatusEnum.APPROVED));
    }
    const where = and(...conditions);

    return this.getRatingSummary(where);
  }

  private async getRatingSummary(where: SQL | undefined) {
    const rows = await this.db.client
      .select({ rating: reviewsTable.rating, count: count() })
      .from(reviewsTable)
      .where(where)
      .groupBy(reviewsTable.rating);

    const counts = new Map(rows.map((row) => [row.rating, Number(row.count)]));
    const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
    const weighted = [...counts].reduce(
      (sum, [rating, value]) => sum + rating * value,
      0,
    );

    return {
      total,
      average: total > 0 ? weighted / total : 0,
      distribution: [5, 4, 3, 2, 1].map((rating) => {
        const value = counts.get(rating) ?? 0;
        return {
          rating,
          count: value,
          percentage: total > 0 ? Math.round((value / total) * 100) : 0,
        };
      }),
    };
  }

  async listProductReviews(
    productId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithPublicRelations>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [eq(reviewsTable.productId, productId)];

    if (params.status) conditions.push(eq(reviewsTable.status, params.status));
    if (params.rating) conditions.push(eq(reviewsTable.rating, params.rating));
    if (params.minRating)
      conditions.push(sql`${reviewsTable.rating} >= ${params.minRating}`);
    if (params.maxRating)
      conditions.push(sql`${reviewsTable.rating} <= ${params.maxRating}`);
    if (params.featuredOnly === true)
      conditions.push(eq(reviewsTable.isFeatured, true));
    if (params.removedOnly === true)
      conditions.push(eq(reviewsTable.isRemovedByAdmin, true));
    if (params.removedOnly === false)
      conditions.push(eq(reviewsTable.isRemovedByAdmin, false));

    const where = and(...conditions);

    const [totalRow] = await this.db.client
      .select({ value: count() })
      .from(reviewsTable)
      .where(where);

    const data: ReviewWithPublicRelations[] =
      await this.db.client.query.reviewsTable.findMany({
        where,
        limit,
        offset,
        orderBy: [desc(reviewsTable.createdAt), desc(reviewsTable.id)],
        with: {
          user: true,
          product: {
            with: {
              thumbnail: true,
              translations: true,
            },
          },
          orderItem: {
            with: {
              order: true,
            },
          },
          images: {
            orderBy: asc(reviewImagesTable.displayOrder),
            with: {
              media: true,
            },
          },
          reports: {
            orderBy: desc(reviewReportsTable.createdAt),
          },
        },
      });

    return {
      data,
      meta: {
        page,
        limit,
        total: totalRow?.value ?? 0,
        pages: Math.ceil((totalRow?.value ?? 0) / limit),
      },
    };
  }

  async getShopReviewSummary(shopId: string) {
    const shopProductIds = this.db.client
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.shopId, shopId));

    const conditions: SQL[] = [
      eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
      eq(reviewsTable.isRemovedByAdmin, false),
      inArray(reviewsTable.productId, shopProductIds),
    ];
    const where = and(...conditions);

    return this.getRatingSummary(where);
  }

  async listPublicShopReviews(
    shopId: string,
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithPublicRelations>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const offset = (page - 1) * limit;

    const shopProductIds = this.db.client
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.shopId, shopId));

    const conditions: SQL[] = [
      eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
      eq(reviewsTable.isRemovedByAdmin, false),
      inArray(reviewsTable.productId, shopProductIds),
    ];
    const where = and(...conditions);

    const [totalRow] = await this.db.client
      .select({ value: count() })
      .from(reviewsTable)
      .where(where);

    const data: ReviewWithPublicRelations[] =
      await this.db.client.query.reviewsTable.findMany({
        where,
        limit,
        offset,
        orderBy: [desc(reviewsTable.createdAt), desc(reviewsTable.id)],
        with: {
          user: true,
          product: {
            with: {
              thumbnail: true,
              translations: true,
            },
          },
          orderItem: {
            with: {
              order: true,
            },
          },
          images: {
            orderBy: asc(reviewImagesTable.displayOrder),
            with: {
              media: true,
            },
          },
          reports: {
            orderBy: desc(reviewReportsTable.createdAt),
          },
        },
      });

    return {
      data,
      meta: {
        page,
        limit,
        total: totalRow?.value ?? 0,
        pages: Math.ceil((totalRow?.value ?? 0) / limit),
      },
    };
  }

  async listAdminReviews(
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithAdminRelations>> {
    return this.listProductReviewsForAdmin(params);
  }

  async getReviewById(
    reviewId: string,
  ): Promise<ReviewWithAdminRelations | null> {
    const review = await this.db.client.query.reviewsTable.findFirst({
      where: eq(reviewsTable.id, reviewId),
      with: {
        user: true,
        product: {
          with: {
            thumbnail: true,
            translations: true,
            shop: {
              with: {
                translations: true,
              },
            },
          },
        },
        orderItem: {
          with: {
            order: true,
          },
        },
        images: {
          orderBy: asc(reviewImagesTable.displayOrder),
          with: {
            media: true,
          },
        },
        reports: {
          orderBy: desc(reviewReportsTable.createdAt),
          with: {
            reportedBySeller: true,
            resolvedByAdmin: true,
          },
        },
      },
    });

    return review ?? null;
  }

  async listFeaturedPublicReviews(
    limit = 10,
  ): Promise<ReviewWithFeaturedRelations[]> {
    return this.db.client.query.reviewsTable.findMany({
      where: and(
        eq(reviewsTable.isFeatured, true),
        eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
        eq(reviewsTable.isRemovedByAdmin, false),
      ),
      orderBy: [desc(reviewsTable.featuredAt), desc(reviewsTable.id)],
      limit,
      with: {
        user: true,
        product: {
          with: {
            translations: true,
            thumbnail: true,
          },
        },
      },
    });
  }

  private async listProductReviewsForAdmin(
    params: ReviewListParams = {},
  ): Promise<ReviewPaginatedResult<ReviewWithAdminRelations>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];

    if (params.status) conditions.push(eq(reviewsTable.status, params.status));
    if (params.rating) conditions.push(eq(reviewsTable.rating, params.rating));
    if (params.minRating)
      conditions.push(sql`${reviewsTable.rating} >= ${params.minRating}`);
    if (params.maxRating)
      conditions.push(sql`${reviewsTable.rating} <= ${params.maxRating}`);
    if (params.featuredOnly === true)
      conditions.push(eq(reviewsTable.isFeatured, true));
    if (params.removedOnly === true)
      conditions.push(eq(reviewsTable.isRemovedByAdmin, true));
    if (params.reportedOnly === true) {
      conditions.push(
        sql`exists (select 1 from review_reports rr where rr.review_id = ${reviewsTable.id})`,
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRow] = await this.db.client
      .select({ value: count() })
      .from(reviewsTable)
      .where(where);

    const data: ReviewWithAdminRelations[] =
      await this.db.client.query.reviewsTable.findMany({
        where,
        limit,
        offset,
        orderBy: [desc(reviewsTable.createdAt), desc(reviewsTable.id)],
        with: {
          user: true,
          product: {
            with: {
              thumbnail: true,
              translations: true,
              shop: {
                with: {
                  translations: true,
                },
              },
            },
          },
          orderItem: {
            with: {
              order: true,
            },
          },
          images: {
            orderBy: asc(reviewImagesTable.displayOrder),
            with: {
              media: true,
            },
          },
          reports: {
            orderBy: desc(reviewReportsTable.createdAt),
            with: {
              reportedBySeller: true,
              resolvedByAdmin: true,
            },
          },
        },
      });

    return {
      data,
      meta: {
        page,
        limit,
        total: totalRow?.value ?? 0,
        pages: Math.ceil((totalRow?.value ?? 0) / limit),
      },
    };
  }
}
