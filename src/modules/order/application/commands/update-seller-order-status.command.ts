import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { I18nService } from 'nestjs-i18n';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShippingStatusEnum } from '@/_db/drizzle/enum/shipping-status.enum';
import { OrderStatusChangedEvent } from '@/libs/modules/events/events';
import { emitOrderStatusChanged } from '../utils/emit-order-status-changed';
import type { TAuthorizedShop } from '@/libs/types';
import { CatalogQueryService } from '@/modules/catalog/application/queries';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { OrderStatus } from '../../domain/order-status';
import { OrderPaymentService } from '@/modules/payment/application/order-payment.service';
import { OrderRepository } from '../../repositories/order.repository';
import { assertOrderNotStale } from '../assert-order-not-stale.util';
import type { UpdateSellerOrderStatusParams } from './command.params';
import {
  assertSellerSubscriptionAllowsFulfillment,
  mapSellerOrderResponse,
  requireSellerOrderDetail,
  rethrowOrderDomainError,
} from './seller-order-command.helpers';

@Injectable()
export class UpdateSellerOrderStatusCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly orderRepository: OrderRepository,
    private readonly eventEmitter: EventEmitter2,
    private readonly catalogQueryService: CatalogQueryService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
    private readonly i18n: I18nService,
    private readonly orderPaymentService: OrderPaymentService,
  ) {}

  async execute(
    shop: TAuthorizedShop,
    orderId: string,
    sellerUserId: string,
    params: UpdateSellerOrderStatusParams,
    lang: string,
  ) {
    const { result, emitPayload } = await this.db.transaction(async (tx) => {
      await assertSellerSubscriptionAllowsFulfillment(
        this.checkSellerSubscription,
        shop.id,
        lang,
        this.i18n,
        tx,
      );
      const order = await this.orderRepository.getOrderByIdAndShopId(
        orderId,
        shop.id,
        { tx, lock: true },
      );

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      assertOrderNotStale(order.updatedAt, params.expectedUpdatedAt);

      const previousStatus = order.status;
      const previousPaymentStatus = order.paymentStatus;
      const shipment =
        params.status === OrderStatus.DELIVERED
          ? await this.orderRepository.getShipmentByOrderId(orderId, tx)
          : undefined;
      if (
        params.status === OrderStatus.DELIVERED &&
        shipment?.shippingMethod !== 'SELF_DELIVERY' &&
        shipment?.shippingMethod !== 'CUSTOMER_PICKUP'
      ) {
        throw new BadRequestException(
          'Only self-delivery or customer pickup can be marked delivered by the seller.',
        );
      }

      try {
        order.updateStatusBySeller(params.status);
      } catch (error) {
        rethrowOrderDomainError(error);
      }

      if (params.status === OrderStatus.COMPLETED) {
        order.paymentStatus = await this.orderPaymentService.synchronize(
          order,
          previousPaymentStatus,
          'complete',
          tx,
        );
      }

      await this.orderRepository.save(order, { tx });

      if (params.status === OrderStatus.DELIVERED && shipment) {
        await this.orderRepository.updateShipment(
          orderId,
          {
            deliveredAt: new Date(),
            status: ShippingStatusEnum.DELIVERED,
          },
          { tx },
        );
      }

      const historyNotes = buildSellerStatusHistoryNotes(
        params,
        order.paymentMethod,
      );

      await this.orderRepository.createOrderStatusHistory(
        {
          orderId,
          fromStatus: previousStatus,
          toStatus: params.status,
          notes: historyNotes,
          changedBy: sellerUserId,
        },
        { tx },
      );

      const updated = requireSellerOrderDetail(
        await this.orderRepository.getSellerOrderDetail(orderId, shop.id, tx),
        'Order not found after update',
      );

      return {
        result: await mapSellerOrderResponse(
          updated,
          shop,
          lang,
          this.catalogQueryService,
          this.checkSellerSubscription,
          tx,
        ),
        emitPayload: {
          orderId,
          orderNumber: order.orderNumber,
          fromStatus: previousStatus,
          toStatus: params.status,
          changedByUserId: sellerUserId,
          shopId: shop.id,
          buyerUserId: order.userId,
          notes: historyNotes,
        },
      };
    });

    emitOrderStatusChanged(
      this.eventEmitter,
      new OrderStatusChangedEvent(emitPayload),
    );

    return result;
  }
}

function buildSellerStatusHistoryNotes(
  params: UpdateSellerOrderStatusParams,
  paymentMethod: string | null,
): string {
  if (params.notes) {
    return params.notes;
  }

  switch (params.status) {
    case OrderStatus.PROCESSING:
      return 'Order accepted by seller';
    case OrderStatus.CONFIRMED:
      return 'Order packed and ready to ship';
    case OrderStatus.DELIVERED:
      return 'Order marked as delivered by seller';
    case OrderStatus.COMPLETED:
      return paymentMethod === 'COD'
        ? 'COD payment confirmed by seller'
        : 'Order completed by seller';
    default:
      return `Status updated to ${params.status} by seller`;
  }
}
