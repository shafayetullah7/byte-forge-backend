import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lte,
  ne,
  sql,
} from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  orderItemsTable,
  ordersTable,
  productsTable,
} from '@/_db/drizzle/schema';
import { OrderStatusEnum } from '@/_db/drizzle/enum';

@Injectable()
export class SellerAnalyticsRepository {
  constructor(private readonly db: DrizzleService) {}

  async getOrdersLast30Days(shopId: string, since: Date, until: Date) {
    const [row] = await this.db.client
      .select({
        count: count(),
        revenue: sql<string>`round(coalesce(sum(case when ${ordersTable.status} = ${OrderStatusEnum.COMPLETED} then ${ordersTable.total} else 0 end), 0), 2)::text`,
      })
      .from(ordersTable)
      .where(
        and(
          eq(ordersTable.shopId, shopId),
          gte(ordersTable.createdAt, since),
          lte(ordersTable.createdAt, until),
          ne(ordersTable.status, OrderStatusEnum.CANCELLED),
        ),
      );

    return {
      count: row?.count ?? 0,
      revenue: row?.revenue ?? '0.00',
    };
  }

  getTopProducts(shopId: string, since: Date, until: Date) {
    return this.db.client
      .select({
        productId: orderItemsTable.productId,
        productName: sql<string>`max(${orderItemsTable.productName})`,
        unitsSold: sql<number>`sum(${orderItemsTable.quantity})::bigint`.mapWith(
          Number,
        ),
        revenue: sql<string>`round(coalesce(sum(${orderItemsTable.subtotal}), 0), 2)::text`,
      })
      .from(orderItemsTable)
      .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
      .where(
        and(
          eq(ordersTable.shopId, shopId),
          gte(ordersTable.createdAt, since),
          lte(ordersTable.createdAt, until),
          inArray(ordersTable.status, [
            OrderStatusEnum.COMPLETED,
            OrderStatusEnum.DELIVERED,
          ]),
        ),
      )
      .groupBy(orderItemsTable.productId)
      .orderBy(
        desc(sql`sum(${orderItemsTable.quantity})`),
        asc(orderItemsTable.productId),
      )
      .limit(5);
  }

  findProducts(shopId: string, productIds: string[]) {
    if (productIds.length === 0) return Promise.resolve([]);
    return this.db.client.query.productsTable.findMany({
      where: and(
        eq(productsTable.shopId, shopId),
        inArray(productsTable.id, productIds),
      ),
      columns: { id: true, slug: true },
      with: {
        translations: { columns: { locale: true, name: true } },
        thumbnail: { columns: { id: true, url: true } },
      },
    });
  }
}
