import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ordersTable, productsTable, reviewsTable } from '@/_db/drizzle/schema';
import { OrderStatusEnum, ReviewStatusEnum } from '@/_db/drizzle/enum';

/** Cross-domain read model: retain the existing batched aggregation queries. */
export async function readPublicShopMetrics(
  db: DrizzleService,
  shopIds: string[],
) {
  const [productCounts, orderCounts, reviewStats] = shopIds.length
    ? await Promise.all([
        db.client
          .select({
            shopId: productsTable.shopId,
            value: count(),
          })
          .from(productsTable)
          .where(
            and(
              inArray(productsTable.shopId, shopIds),
              eq(productsTable.status, 'ACTIVE'),
              eq(productsTable.productType, 'plant'),
            ),
          )
          .groupBy(productsTable.shopId),
        db.client
          .select({
            shopId: ordersTable.shopId,
            value: count(),
          })
          .from(ordersTable)
          .where(
            and(
              inArray(ordersTable.shopId, shopIds),
              eq(ordersTable.status, OrderStatusEnum.COMPLETED),
            ),
          )
          .groupBy(ordersTable.shopId),
        db.client
          .select({
            shopId: productsTable.shopId,
            avg: sql<string>`coalesce(avg(${reviewsTable.rating}), 0)`,
            cnt: count(),
          })
          .from(reviewsTable)
          .innerJoin(
            productsTable,
            eq(productsTable.id, reviewsTable.productId),
          )
          .where(
            and(
              inArray(productsTable.shopId, shopIds),
              eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
              eq(reviewsTable.isRemovedByAdmin, false),
            ),
          )
          .groupBy(productsTable.shopId),
      ])
    : [[], [], []];

  return { productCounts, orderCounts, reviewStats };
}

export async function readShopMetrics(db: DrizzleService, shopId: string) {
  const [productCount, orderCount, reviewStat] = await Promise.all([
    db.client
      .select({ value: count() })
      .from(productsTable)
      .where(
        and(
          eq(productsTable.shopId, shopId),
          eq(productsTable.status, 'ACTIVE'),
          eq(productsTable.productType, 'plant'),
        ),
      ),
    db.client
      .select({ value: count() })
      .from(ordersTable)
      .where(
        and(
          eq(ordersTable.shopId, shopId),
          eq(ordersTable.status, OrderStatusEnum.COMPLETED),
        ),
      ),
    db.client
      .select({
        avg: sql<string>`coalesce(avg(${reviewsTable.rating}), 0)`,
        cnt: count(),
      })
      .from(reviewsTable)
      .innerJoin(productsTable, eq(productsTable.id, reviewsTable.productId))
      .where(
        and(
          eq(productsTable.shopId, shopId),
          eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
          eq(reviewsTable.isRemovedByAdmin, false),
        ),
      ),
  ]);

  return {
    totalProducts: Number(productCount[0]?.value ?? 0),
    completedOrders: Number(orderCount[0]?.value ?? 0),
    averageRating: Number(reviewStat[0]?.avg ?? 0),
    reviewCount: Number(reviewStat[0]?.cnt ?? 0),
  };
}
