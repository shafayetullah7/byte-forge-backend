import { eq, inArray, and, like, sql } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  ordersTable,
  orderItemsTable,
  orderAddressTable,
  orderStatusHistoryTable,
  orderGroupsTable,
  TOrder,
  TNewOrder,
  TOrderItem,
  TNewOrderItem,
  TOrderAddress,
  TNewOrderAddress,
  TOrderStatusHistory,
  TNewOrderStatusHistory,
  TOrderGroup,
  TNewOrderGroup,
} from '@/_db/drizzle/schema/order';
import {
  shipmentsTable,
  TNewShipment,
  TShipment,
} from '@/_db/drizzle/schema/shipping';
import { districtsTable } from '@/_db/drizzle/schema/location/district.schema';
import { districtTranslationsTable } from '@/_db/drizzle/schema/location/district.translation.schema';
import { shopShippingRatesTable } from '@/_db/drizzle/schema/shop/shop.shipping-rates.schema';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { DrizzleTx, TLockTransaction } from '@/libs/db/types';
import { Order } from '../domain/order.entity';
import { OrderGroup } from '../domain/order-group.entity';
import { OrderReadQueries } from './order-read.queries';
import {
  mapOrderEntityToUpdatePatch,
  mapOrderGroupRowToEntity,
  mapOrderRowToEntity,
} from './order.repository.mapper';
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

export type {
  AdminOrderWithRelations,
  BuyerOrderStats,
  BuyerOrderWithRelations,
  GetAdminOrdersParams,
  GetBuyerOrderGroupsParams,
  GetSellerOrdersParams,
  OrderPaymentMethodCatalog,
  SellerOrderStats,
  SellerOrderWithRelations,
} from './order.repository.types';

@Injectable()
export class OrderRepository {
  private readonly readQueries: OrderReadQueries;

  constructor(private readonly db: DrizzleService) {
    this.readQueries = new OrderReadQueries(db);
  }

  async createOrder(
    data: TNewOrder,
    transaction?: TLockTransaction,
  ): Promise<Order> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [order] = await executor
      .insert(ordersTable)
      .values(data)
      .returning()
      .execute();
    return mapOrderRowToEntity(order);
  }

  /**
   * Allocate and insert together. The unique index is the final arbiter even
   * if another writer wins the candidate number after allocation.
   */
  async createNumberedOrder(
    data: Omit<TNewOrder, 'orderNumber'>,
    transaction: { tx: DrizzleTx },
  ): Promise<Order> {
    const { tx } = transaction;
    const first = await this.nextOrderNumber(transaction);
    const separator = first.lastIndexOf('-') + 1;
    const prefix = first.slice(0, separator);
    let counter = BigInt(first.slice(separator));

    for (let attempt = 0; attempt < 16; attempt++) {
      const orderNumber = `${prefix}${String(counter).padStart(4, '0')}`;
      const [row] = await tx
        .insert(ordersTable)
        .values({ ...data, orderNumber })
        .onConflictDoNothing({ target: ordersTable.orderNumber })
        .returning()
        .execute();
      if (row) return mapOrderRowToEntity(row);

      // Only order-number conflicts are ignored. Other constraint violations
      // still abort checkout; no payment, stock or cart writes are replayed.
      counter += 1n;
    }
    throw new ServiceUnavailableException('Unable to allocate an order number');
  }

  async getOrderById(id: string): Promise<Order | undefined> {
    const [order] = await this.db.client
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .execute();
    return order ? mapOrderRowToEntity(order) : undefined;
  }

  async getOrderRowById(id: string): Promise<TOrder | undefined> {
    const [order] = await this.db.client
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .execute();
    return order;
  }

  async getOrderByIdAndUserId(
    id: string,
    userId: string,
    transaction?: TLockTransaction,
  ): Promise<Order | undefined> {
    const row = await this.getOrderRowByIdAndUserId(id, userId, transaction);
    return row ? mapOrderRowToEntity(row) : undefined;
  }

  async getOrderRowByIdAndUserId(
    id: string,
    userId: string,
    transaction?: TLockTransaction,
  ): Promise<TOrder | undefined> {
    const executor = this.db.getExecutor(transaction?.tx);
    const baseQuery = executor
      .select()
      .from(ordersTable)
      .where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId)));

    const lockQuery = transaction?.lock ? baseQuery.for('update') : baseQuery;
    const [order] = await lockQuery.execute();
    return order;
  }

  async getOrderByIdAndShopId(
    id: string,
    shopId: string,
    transaction?: TLockTransaction,
  ): Promise<Order | undefined> {
    const row = await this.getOrderRowByIdAndShopId(id, shopId, transaction);
    return row ? mapOrderRowToEntity(row) : undefined;
  }

  async getOrderRowByIdAndShopId(
    id: string,
    shopId: string,
    transaction?: TLockTransaction,
  ): Promise<TOrder | undefined> {
    const executor = this.db.getExecutor(transaction?.tx);
    const baseQuery = executor
      .select()
      .from(ordersTable)
      .where(and(eq(ordersTable.id, id), eq(ordersTable.shopId, shopId)));

    const lockQuery = transaction?.lock ? baseQuery.for('update') : baseQuery;
    const [order] = await lockQuery.execute();
    return order;
  }

  async getOrderItemsByOrderId(
    orderId: string,
    tx?: DrizzleTx,
  ): Promise<TOrderItem[]> {
    return await this.db
      .getExecutor(tx)
      .select()
      .from(orderItemsTable)
      .where(eq(orderItemsTable.orderId, orderId))
      .execute();
  }

  async createShipment(
    data: TNewShipment,
    transaction?: TLockTransaction,
  ): Promise<TShipment> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [shipment] = await executor
      .insert(shipmentsTable)
      .values(data)
      .returning()
      .execute();
    return shipment;
  }

  async getShipmentByOrderId(
    orderId: string,
    tx?: DrizzleTx,
  ): Promise<TShipment | undefined> {
    const [shipment] = await this.db
      .getExecutor(tx)
      .select()
      .from(shipmentsTable)
      .where(eq(shipmentsTable.orderId, orderId))
      .execute();
    return shipment;
  }

  async updateShipment(
    orderId: string,
    data: Partial<TShipment>,
    transaction?: TLockTransaction,
  ): Promise<TShipment> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [shipment] = await executor
      .update(shipmentsTable)
      .set(data)
      .where(eq(shipmentsTable.orderId, orderId))
      .returning()
      .execute();
    return shipment;
  }

  async updateOrder(
    id: string,
    data: Partial<TOrder>,
    transaction?: TLockTransaction,
  ): Promise<Order> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [order] = await executor
      .update(ordersTable)
      .set(data)
      .where(eq(ordersTable.id, id))
      .returning()
      .execute();
    return mapOrderRowToEntity(order);
  }

  async save(order: Order, transaction?: TLockTransaction): Promise<Order> {
    return this.updateOrder(
      order.id,
      mapOrderEntityToUpdatePatch(order),
      transaction,
    );
  }

  async updateOrderGroup(
    id: string,
    data: Partial<TOrderGroup>,
    transaction?: TLockTransaction,
  ): Promise<OrderGroup> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [group] = await executor
      .update(orderGroupsTable)
      .set(data)
      .where(eq(orderGroupsTable.id, id))
      .returning()
      .execute();
    return mapOrderGroupRowToEntity(group);
  }

  async getOrdersByGroupId(groupId: string): Promise<TOrder[]> {
    return await this.db.client
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.groupId, groupId))
      .orderBy(ordersTable.createdAt)
      .execute();
  }

  async createOrderItem(
    data: TNewOrderItem,
    transaction?: TLockTransaction,
  ): Promise<TOrderItem> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [item] = await executor
      .insert(orderItemsTable)
      .values(data)
      .returning()
      .execute();
    return item;
  }

  async createOrderItems(
    items: TNewOrderItem[],
    transaction?: TLockTransaction,
  ): Promise<TOrderItem[]> {
    const executor = this.db.getExecutor(transaction?.tx);
    const result = await executor
      .insert(orderItemsTable)
      .values(items)
      .returning()
      .execute();
    return result;
  }

  async createOrderAddress(
    data: TNewOrderAddress,
    transaction?: TLockTransaction,
  ): Promise<TOrderAddress> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [address] = await executor
      .insert(orderAddressTable)
      .values(data)
      .returning()
      .execute();
    return address;
  }

  async createOrderStatusHistory(
    data: TNewOrderStatusHistory,
    transaction?: TLockTransaction,
  ): Promise<TOrderStatusHistory> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [history] = await executor
      .insert(orderStatusHistoryTable)
      .values(data)
      .returning()
      .execute();
    return history;
  }

  async createOrderGroup(
    data: TNewOrderGroup,
    transaction?: TLockTransaction,
  ): Promise<OrderGroup> {
    const executor = this.db.getExecutor(transaction?.tx);
    const [group] = await executor
      .insert(orderGroupsTable)
      .values(data)
      .returning()
      .execute();
    return mapOrderGroupRowToEntity(group);
  }

  async nextOrderNumber(transaction: { tx: DrizzleTx }): Promise<string> {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `BF-${year}-${month}-`;

    const executor = transaction.tx;
    // Serialize allocation until the order is inserted and the transaction ends.
    await executor.execute(
      sql`SELECT pg_advisory_xact_lock(419073, hashtext(${prefix}))`,
    );

    const suffix = sql<string>`substring(${ordersTable.orderNumber} from ${prefix.length + 1})`;
    const [row] = await executor
      .select({
        counter: sql<string>`coalesce(max(cast(${suffix} as numeric)), 0)`,
      })
      .from(ordersTable)
      .where(
        and(
          like(ordersTable.orderNumber, `${prefix}%`),
          sql`${suffix} ~ '^[0-9]+$'`,
        ),
      )
      .execute();

    const counter = BigInt(row?.counter ?? '0') + 1n;
    return `${prefix}${String(counter).padStart(4, '0')}`;
  }

  async getShopShippingRatesForDistrict(
    shopIds: string[],
    districtId: string,
    tx?: DrizzleTx,
  ): Promise<Array<{ shopId: string; cost: string }>> {
    if (shopIds.length === 0) {
      return [];
    }

    return this.db.getExecutor(tx).query.shopShippingRatesTable.findMany({
      where: and(
        inArray(shopShippingRatesTable.shopId, shopIds),
        eq(shopShippingRatesTable.districtId, districtId),
      ),
      columns: {
        shopId: true,
        cost: true,
      },
    });
  }

  async getDistrictTranslatedName(
    districtId: string,
    lang: string,
    tx?: DrizzleTx,
  ): Promise<string> {
    const [row] = await this.db
      .getExecutor(tx)
      .select({
        districtName: districtTranslationsTable.name,
      })
      .from(districtsTable)
      .leftJoin(
        districtTranslationsTable,
        eq(districtsTable.id, districtTranslationsTable.districtId),
      )
      .where(
        and(
          eq(districtsTable.id, districtId),
          eq(districtTranslationsTable.locale, lang),
        ),
      )
      .execute();

    return row?.districtName ?? '';
  }

  async findCheckoutGroup(groupId: string, userId: string, tx: DrizzleTx) {
    return tx.query.orderGroupsTable.findFirst({
      where: and(
        eq(orderGroupsTable.id, groupId),
        eq(orderGroupsTable.userId, userId),
      ),
      with: {
        orders: {
          orderBy: [
            sql`length(${ordersTable.orderNumber})`,
            ordersTable.orderNumber,
          ],
          with: {
            items: { columns: { id: true } },
            shop: { with: { translations: true } },
          },
        },
      },
    });
  }

  async getOrderGroupWithOrders(
    groupId: string,
  ): Promise<(TOrderGroup & { orders: TOrder[] }) | undefined> {
    const [group] = await this.db.client.query.orderGroupsTable.findMany({
      where: eq(orderGroupsTable.id, groupId),
      with: {
        orders: true,
      },
    });
    return group;
  }

  async getOrdersWithItemsByGroupId(groupId: string): Promise<TOrder[]> {
    const orders = await this.db.client.query.ordersTable.findMany({
      where: eq(ordersTable.groupId, groupId),
      with: {
        items: true,
        address: true,
        statusHistory: {
          orderBy: orderStatusHistoryTable.createdAt,
        },
      },
    });
    return orders;
  }

  getBuyerOrderStats(userId: string): Promise<BuyerOrderStats> {
    return this.readQueries.getBuyerOrderStats(userId);
  }

  getBuyerOrderGroupsPaginated(params: GetBuyerOrderGroupsParams): Promise<{
    groups: (TOrderGroup & { orders: BuyerOrderWithRelations[] })[];
    total: number;
  }> {
    return this.readQueries.getBuyerOrderGroupsPaginated(params);
  }

  getSellerOrderStats(shopId: string): Promise<SellerOrderStats> {
    return this.readQueries.getSellerOrderStats(shopId);
  }

  getSellerOrdersPaginated(params: GetSellerOrdersParams): Promise<{
    orders: SellerOrderWithRelations[];
    total: number;
  }> {
    return this.readQueries.getSellerOrdersPaginated(params);
  }

  getSellerOrderDetail(
    orderId: string,
    shopId: string,
    tx?: DrizzleTx,
  ): Promise<SellerOrderWithRelations | null> {
    return this.readQueries.getSellerOrderDetail(orderId, shopId, tx);
  }

  getAdminOrderStats(filters?: {
    shopId?: string;
    userId?: string;
  }): Promise<SellerOrderStats> {
    return this.readQueries.getAdminOrderStats(filters);
  }

  getAdminOrdersPaginated(params: GetAdminOrdersParams): Promise<{
    orders: AdminOrderWithRelations[];
    total: number;
  }> {
    return this.readQueries.getAdminOrdersPaginated(params);
  }

  getAdminOrderDetail(
    orderId: string,
    lang: string = 'en',
  ): Promise<AdminOrderWithRelations | null> {
    return this.readQueries.getAdminOrderDetail(orderId, lang);
  }

  getBuyerOrderGroupWithDetails(
    groupId: string,
    userId: string,
    lang: string = 'en',
  ): Promise<BuyerOrderGroupWithDetails | null> {
    return this.readQueries.getBuyerOrderGroupWithDetails(
      groupId,
      userId,
      lang,
    );
  }
}
