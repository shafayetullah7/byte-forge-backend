import type { DrizzleTx } from '@/libs/db/types';
import type { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import type { OrderPaymentService } from '@/modules/payment/application/order-payment.service';
import type { Order } from '../../domain/order.entity';
import type { OrderStatus } from '../../domain/order-status';
import type { OrderRepository } from '../../repositories/order.repository';

type CancellationContext = {
  order: Order;
  previousStatus: OrderStatus;
  previousPaymentStatus: string;
  actorId: string;
  notes: string;
};

/** Persist a validated cancellation while the caller holds the order row lock. */
export async function persistOrderCancellation(
  context: CancellationContext,
  repository: OrderRepository,
  payment: OrderPaymentService,
  inventory: InventoryCommandService,
  tx: DrizzleTx,
): Promise<void> {
  const { order, previousStatus, previousPaymentStatus, actorId, notes } =
    context;
  const items = await repository.getOrderItemsByOrderId(order.id, tx);

  order.paymentStatus = await payment.synchronize(
    order,
    previousPaymentStatus,
    'cancel',
    tx,
  );
  await repository.save(order, { tx });
  await inventory.releaseOrderReservation(
    items.map((item) => ({
      variantId: item.variantId,
      shopId: order.shopId,
      quantity: item.quantity,
      productName: item.productName,
    })),
    order.id,
    actorId,
    tx,
  );
  await repository.createOrderStatusHistory(
    {
      orderId: order.id,
      fromStatus: previousStatus,
      toStatus: order.status,
      notes,
      changedBy: actorId,
    },
    { tx },
  );
}
