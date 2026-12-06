import { Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { OrderStatusEnum } from '@/_db/drizzle/enum/order-status.enum';
import { OrderStatusChangedEvent } from '@/libs/modules/events/events';
import { emitOrderStatusChanged } from '../utils/emit-order-status-changed';
import type { TAuthorizedShop } from '@/libs/types';
import { CatalogQueryService } from '@/modules/catalog/application/queries';
import { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import { assertOrderNotStale } from '../assert-order-not-stale.util';
import { OrderPaymentService } from '@/modules/payment/application/order-payment.service';
import { OrderRepository } from '../../repositories/order.repository';
import { persistOrderCancellation } from './persist-order-cancellation';
import type { CancelSellerOrderParams } from './command.params';
import {
  mapSellerOrderResponse,
  requireSellerOrderDetail,
  rethrowOrderDomainError,
} from './seller-order-command.helpers';

@Injectable()
export class CancelSellerOrderCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly orderRepository: OrderRepository,
    private readonly inventoryCommandService: InventoryCommandService,
    private readonly eventEmitter: EventEmitter2,
    private readonly catalogQueryService: CatalogQueryService,
    private readonly orderPaymentService: OrderPaymentService,
  ) {}

  async execute(
    shop: TAuthorizedShop,
    orderId: string,
    sellerUserId: string,
    params: CancelSellerOrderParams,
    lang: string,
  ) {
    const { result, emitPayload } = await this.db.transaction(async (tx) => {
      const order = await this.orderRepository.getOrderByIdAndShopId(
        orderId,
        shop.id,
        { tx, lock: true },
      );

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      assertOrderNotStale(order.updatedAt, params.expectedUpdatedAt);

      if (order.isCancelledOrExpired()) {
        const existing = requireSellerOrderDetail(
          await this.orderRepository.getSellerOrderDetail(orderId, shop.id, tx),
          'Order not found',
        );
        return {
          result: await mapSellerOrderResponse(
            existing,
            shop,
            lang,
            this.catalogQueryService,
            undefined,
            tx,
          ),
          emitPayload: null,
        };
      }

      const previousStatus = order.status;
      const previousPaymentStatus = order.paymentStatus;

      try {
        order.cancelBySeller(params.reason);
      } catch (error) {
        rethrowOrderDomainError(error);
      }

      await persistOrderCancellation(
        {
          order,
          previousStatus,
          previousPaymentStatus,
          actorId: sellerUserId,
          notes: params.reason,
        },
        this.orderRepository,
        this.orderPaymentService,
        this.inventoryCommandService,
        tx,
      );

      const updated = requireSellerOrderDetail(
        await this.orderRepository.getSellerOrderDetail(orderId, shop.id, tx),
        'Order not found after cancellation',
      );

      return {
        result: await mapSellerOrderResponse(
          updated,
          shop,
          lang,
          this.catalogQueryService,
          undefined,
          tx,
        ),
        emitPayload: {
          orderId,
          orderNumber: order.orderNumber,
          fromStatus: previousStatus,
          toStatus: OrderStatusEnum.CANCELLED,
          changedByUserId: sellerUserId,
          shopId: shop.id,
          buyerUserId: order.userId,
          notes: params.reason,
        },
      };
    });

    if (emitPayload) {
      emitOrderStatusChanged(
        this.eventEmitter,
        new OrderStatusChangedEvent(emitPayload),
      );
    }

    return result;
  }
}
