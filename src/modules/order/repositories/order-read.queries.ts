import {
  eq,
  inArray,
  count,
  desc,
  and,
  or,
  like,
  sql,
  SQL,
  gte,
  lte,
  asc,
} from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  ordersTable,
  orderItemsTable,
  orderAddressTable,
  orderStatusHistoryTable,
  orderGroupsTable,
  type TOrderGroup,
} from '@/_db/drizzle/schema/order';
import type { TOrderStatus, TPaymentStatus } from '@/_db/drizzle/enum';
import type { DrizzleTx } from '@/libs/db/types';
import type {
  AdminOrderWithRelations,
  BuyerOrderStats,
  BuyerOrderWithRelations,
  BuyerOrderGroupWithDetails,
  GetAdminOrdersParams,
  GetBuyerOrderGroupsParams,
  GetSellerOrdersParams,
  SellerOrderStats,
  SellerOrderWithRelations,
} from './order.repository.types';

/** Buyer, seller and admin read models; no order mutations. */
export class OrderReadQueries {
  constructor(private readonly db: DrizzleService) {}

  async getBuyerOrderStats(userId: string): Promise<BuyerOrderStats> {
    const groups = this.db.client
      .select({
        id: orderGroupsTable.id,
        amount: orderGroupsTable.totalAmount,
        active:
          sql<boolean>`bool_or(${ordersTable.status} in ('PENDING_PAYMENT', 'PROCESSING', 'CONFIRMED', 'SHIPPED', 'DELIVERED'))`.as(
            'active',
          ),
        delivered:
          sql<boolean>`bool_or(${ordersTable.status} in ('DELIVERED', 'COMPLETED'))`.as(
            'delivered',
          ),
        cancelled:
          sql<boolean>`bool_or(${ordersTable.status} = 'CANCELLED')`.as(
            'cancelled',
          ),
        completed:
          sql<boolean>`bool_or(${ordersTable.status} = 'COMPLETED')`.as(
            'completed',
          ),
      })
      .from(orderGroupsTable)
      .leftJoin(ordersTable, eq(ordersTable.groupId, orderGroupsTable.id))
      .where(eq(orderGroupsTable.userId, userId))
      .groupBy(orderGroupsTable.id, orderGroupsTable.totalAmount)
      .as('buyer_groups');

    const [stats] = await this.db.client
      .select({
        total: count(),
        active: sql<number>`count(*) filter (where ${groups.active})`.mapWith(
          Number,
        ),
        delivered:
          sql<number>`count(*) filter (where ${groups.delivered})`.mapWith(
            Number,
          ),
        cancelled:
          sql<number>`count(*) filter (where ${groups.cancelled})`.mapWith(
            Number,
          ),
        totalSpent: sql<string>`round(coalesce(sum(${groups.amount}) filter (where ${groups.completed}), 0), 0)::text`,
      })
      .from(groups);

    return stats;
  }

  async getBuyerOrderGroupsPaginated(
    params: GetBuyerOrderGroupsParams,
  ): Promise<{
    groups: (TOrderGroup & {
      orders: BuyerOrderWithRelations[];
    })[];
    total: number;
  }> {
    const {
      userId,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      orderStatus,
      paymentStatus,
      search,
      lang = 'en',
    } = params;

    const offset = (page - 1) * limit;

    const userWhere = eq(orderGroupsTable.userId, userId);
    let groupWhere: SQL | undefined = userWhere;

    if (orderStatus || paymentStatus || search) {
      const orderConditions: SQL[] = [eq(ordersTable.userId, userId)];

      if (orderStatus) {
        orderConditions.push(eq(ordersTable.status, orderStatus));
      }

      if (paymentStatus) {
        orderConditions.push(eq(ordersTable.paymentStatus, paymentStatus));
      }

      if (search) {
        const searchLower = `%${search.toLowerCase()}%`;
        orderConditions.push(
          or(
            like(ordersTable.orderNumber, searchLower),
            sql`EXISTS (
              SELECT 1 FROM shop_translations st
              JOIN shops s ON st.shop_id = s.id
              WHERE s.id = ${ordersTable.shopId}
              AND st.locale = ${lang}
              AND LOWER(st.name) LIKE ${searchLower}
            )`,
            sql`EXISTS (
              SELECT 1 FROM ${orderItemsTable} oi
              WHERE oi.order_id = ${ordersTable.id}
              AND LOWER(oi.product_name) LIKE ${searchLower}
            )`,
          )!,
        );
      }

      // Keep matching IDs in PostgreSQL, including duplicate/null group IDs:
      // IN has the intended membership semantics without a JS array of IDs.
      const matchingGroups = this.db.client
        .select({ groupId: ordersTable.groupId })
        .from(ordersTable)
        .where(and(...orderConditions));
      groupWhere = and(userWhere, inArray(orderGroupsTable.id, matchingGroups));
    }

    // Count total matching groups
    const totalResult = await this.db.client
      .select({ count: count() })
      .from(orderGroupsTable)
      .where(groupWhere)
      .execute();

    // Order by
    const orderByField =
      sortBy === 'createdAt'
        ? orderGroupsTable.createdAt
        : orderGroupsTable.totalAmount;

    // Fetch groups with orders
    const groups = await this.db.client.query.orderGroupsTable.findMany({
      where: groupWhere,
      with: {
        orders: {
          with: {
            items: true,
            address: true,
            statusHistory: {
              orderBy: orderStatusHistoryTable.createdAt,
            },
            shop: {
              with: {
                translations: {
                  where: (t) => eq(t.locale, lang),
                },
                logo: true,
              },
            },
            paymentMethodCatalog: {
              with: {
                logo: true,
              },
            },
          },
        },
      },
      orderBy:
        sortOrder === 'desc'
          ? [desc(orderByField), desc(orderGroupsTable.id)]
          : [asc(orderByField), asc(orderGroupsTable.id)],
      limit,
      offset,
    });

    return {
      groups,
      total: totalResult[0]?.count ?? 0,
    };
  }

  getSellerOrderStats(shopId: string): Promise<SellerOrderStats> {
    return this.aggregateOrderStats(eq(ordersTable.shopId, shopId));
  }

  private async aggregateOrderStats(where?: SQL): Promise<SellerOrderStats> {
    const [stats] = await this.db.client
      .select({
        total: count(),
        pending:
          sql<number>`count(*) filter (where ${ordersTable.status} = 'PENDING_PAYMENT')`.mapWith(
            Number,
          ),
        processing:
          sql<number>`count(*) filter (where ${ordersTable.status} in ('PROCESSING', 'CONFIRMED'))`.mapWith(
            Number,
          ),
        shipped:
          sql<number>`count(*) filter (where ${ordersTable.status} = 'SHIPPED')`.mapWith(
            Number,
          ),
        delivered:
          sql<number>`count(*) filter (where ${ordersTable.status} in ('DELIVERED', 'COMPLETED'))`.mapWith(
            Number,
          ),
        cancelled:
          sql<number>`count(*) filter (where ${ordersTable.status} = 'CANCELLED')`.mapWith(
            Number,
          ),
        revenue: sql<string>`round(coalesce(sum(${ordersTable.total}) filter (where ${ordersTable.status} = 'COMPLETED'), 0), 2)::text`,
      })
      .from(ordersTable)
      .where(where);

    return stats;
  }

  async getSellerOrdersPaginated(params: GetSellerOrdersParams): Promise<{
    orders: SellerOrderWithRelations[];
    total: number;
  }> {
    const {
      shopId,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      orderStatus,
      paymentStatus,
      search,
      dateFrom,
      dateTo,
    } = params;

    const offset = (page - 1) * limit;
    const conditions: SQL[] = [eq(ordersTable.shopId, shopId)];

    if (orderStatus) {
      conditions.push(eq(ordersTable.status, orderStatus));
    }

    if (paymentStatus) {
      conditions.push(eq(ordersTable.paymentStatus, paymentStatus));
    }

    if (dateFrom) {
      conditions.push(gte(ordersTable.createdAt, new Date(dateFrom)));
    }

    if (dateTo) {
      conditions.push(
        lte(ordersTable.createdAt, new Date(`${dateTo}T23:59:59.999Z`)),
      );
    }

    if (search) {
      const searchLower = `%${search.toLowerCase()}%`;
      conditions.push(
        or(
          like(ordersTable.orderNumber, searchLower),
          sql`EXISTS (
            SELECT 1 FROM ${orderItemsTable} oi
            WHERE oi.order_id = ${ordersTable.id}
            AND LOWER(oi.product_name) LIKE ${searchLower}
          )`,
          sql`EXISTS (
            SELECT 1 FROM ${orderAddressTable} oa
            WHERE oa.order_id = ${ordersTable.id}
            AND (
              LOWER(oa.recipient_name) LIKE ${searchLower}
              OR LOWER(oa.phone) LIKE ${searchLower}
            )
          )`,
        )!,
      );
    }

    const whereClause = and(...conditions);

    const totalResult = await this.db.client
      .select({ count: count() })
      .from(ordersTable)
      .where(whereClause)
      .execute();

    const orderByField =
      sortBy === 'total' ? ordersTable.total : ordersTable.createdAt;

    const orders = await this.db.client.query.ordersTable.findMany({
      where: whereClause,
      with: {
        items: true,
        address: true,
        statusHistory: {
          orderBy: orderStatusHistoryTable.createdAt,
          with: {
            changedByUser: {
              columns: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        shipment: true,
        paymentMethodCatalog: {
          with: {
            logo: true,
          },
        },
        user: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
            userName: true,
            email: true,
          },
        },
      },
      orderBy:
        sortOrder === 'desc'
          ? [desc(orderByField), desc(ordersTable.id)]
          : [asc(orderByField), asc(ordersTable.id)],
      limit,
      offset,
    });

    return {
      orders,
      total: totalResult[0]?.count ?? 0,
    };
  }

  async getSellerOrderDetail(
    orderId: string,
    shopId: string,
    tx?: DrizzleTx,
  ): Promise<SellerOrderWithRelations | null> {
    const [order] = await this.db.getExecutor(tx).query.ordersTable.findMany({
      where: and(eq(ordersTable.id, orderId), eq(ordersTable.shopId, shopId)),
      with: {
        items: true,
        address: true,
        statusHistory: {
          orderBy: orderStatusHistoryTable.createdAt,
          with: {
            changedByUser: {
              columns: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        shipment: true,
        paymentMethodCatalog: {
          with: {
            logo: true,
          },
        },
        user: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
            userName: true,
            email: true,
          },
        },
      },
      limit: 1,
    });

    return order ?? null;
  }

  private buildAdminOrderConditions(params: {
    shopId?: string;
    userId?: string;
    orderStatus?: TOrderStatus;
    paymentStatus?: TPaymentStatus;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  }): SQL[] {
    const conditions: SQL[] = [];

    if (params.shopId) {
      conditions.push(eq(ordersTable.shopId, params.shopId));
    }

    if (params.userId) {
      conditions.push(eq(ordersTable.userId, params.userId));
    }

    if (params.orderStatus) {
      conditions.push(eq(ordersTable.status, params.orderStatus));
    }

    if (params.paymentStatus) {
      conditions.push(eq(ordersTable.paymentStatus, params.paymentStatus));
    }

    if (params.dateFrom) {
      conditions.push(gte(ordersTable.createdAt, new Date(params.dateFrom)));
    }

    if (params.dateTo) {
      conditions.push(
        lte(ordersTable.createdAt, new Date(`${params.dateTo}T23:59:59.999Z`)),
      );
    }

    if (params.search) {
      const searchLower = `%${params.search.toLowerCase()}%`;
      conditions.push(
        or(
          like(ordersTable.orderNumber, searchLower),
          sql`EXISTS (
            SELECT 1 FROM ${orderItemsTable} oi
            WHERE oi.order_id = ${ordersTable.id}
            AND LOWER(oi.product_name) LIKE ${searchLower}
          )`,
          sql`EXISTS (
            SELECT 1 FROM ${orderAddressTable} oa
            WHERE oa.order_id = ${ordersTable.id}
            AND (
              LOWER(oa.recipient_name) LIKE ${searchLower}
              OR LOWER(oa.phone) LIKE ${searchLower}
            )
          )`,
        )!,
      );
    }

    return conditions;
  }

  getAdminOrderStats(filters?: {
    shopId?: string;
    userId?: string;
  }): Promise<SellerOrderStats> {
    return this.aggregateOrderStats(
      and(...this.buildAdminOrderConditions(filters ?? {})),
    );
  }

  async getAdminOrdersPaginated(params: GetAdminOrdersParams): Promise<{
    orders: AdminOrderWithRelations[];
    total: number;
  }> {
    const {
      shopId,
      userId,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      orderStatus,
      paymentStatus,
      search,
      dateFrom,
      dateTo,
      lang = 'en',
    } = params;

    const offset = (page - 1) * limit;
    const conditions = this.buildAdminOrderConditions({
      shopId,
      userId,
      orderStatus,
      paymentStatus,
      search,
      dateFrom,
      dateTo,
    });

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const totalResult = await this.db.client
      .select({ count: count() })
      .from(ordersTable)
      .where(whereClause)
      .execute();

    const orderByField =
      sortBy === 'total' ? ordersTable.total : ordersTable.createdAt;

    const orders = await this.db.client.query.ordersTable.findMany({
      where: whereClause,
      with: {
        items: true,
        address: true,
        statusHistory: {
          orderBy: orderStatusHistoryTable.createdAt,
          with: {
            changedByUser: {
              columns: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        shipment: true,
        paymentMethodCatalog: {
          with: {
            logo: true,
          },
        },
        shop: {
          with: {
            translations: {
              where: (t) => eq(t.locale, lang),
            },
          },
        },
      },
      orderBy:
        sortOrder === 'desc'
          ? [desc(orderByField), desc(ordersTable.id)]
          : [asc(orderByField), asc(ordersTable.id)],
      limit,
      offset,
    });

    return {
      orders: orders,
      total: totalResult[0]?.count ?? 0,
    };
  }

  async getAdminOrderDetail(
    orderId: string,
    lang: string = 'en',
  ): Promise<AdminOrderWithRelations | null> {
    const [order] = await this.db.client.query.ordersTable.findMany({
      where: eq(ordersTable.id, orderId),
      with: {
        items: true,
        address: true,
        statusHistory: {
          orderBy: orderStatusHistoryTable.createdAt,
          with: {
            changedByUser: {
              columns: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        shipment: true,
        paymentMethodCatalog: {
          with: {
            logo: true,
          },
        },
        shop: {
          with: {
            translations: {
              where: (t) => eq(t.locale, lang),
            },
          },
        },
      },
      limit: 1,
    });

    return order ?? null;
  }

  async getBuyerOrderGroupWithDetails(
    groupId: string,
    userId: string,
    lang: string = 'en',
  ): Promise<BuyerOrderGroupWithDetails | null> {
    const [group] = await this.db.client.query.orderGroupsTable.findMany({
      where: and(
        eq(orderGroupsTable.id, groupId),
        eq(orderGroupsTable.userId, userId),
      ),
      with: {
        orders: {
          with: {
            items: true,
            address: true,
            statusHistory: {
              orderBy: orderStatusHistoryTable.createdAt,
              with: {
                changedByUser: true,
              },
            },
            shop: {
              with: {
                translations: {
                  where: (t) => eq(t.locale, lang),
                },
                logo: true,
              },
            },
            paymentMethodCatalog: {
              with: {
                logo: true,
              },
            },
            shipment: true,
          },
        },
      },
    });

    return group ?? null;
  }
}
