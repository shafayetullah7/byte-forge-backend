import { OrderStatus } from '../../../../domain/order-status';
import type { Order } from '../../../../domain/order.entity';
import { persistOrderCancellation } from '../../persist-order-cancellation';

describe('persistOrderCancellation', () => {
  function setup() {
    const order = {
      id: 'order',
      shopId: 'shop',
      status: OrderStatus.CANCELLED,
      paymentStatus: 'PENDING',
    } as Order;
    const context = {
      order,
      previousStatus: OrderStatus.PROCESSING,
      previousPaymentStatus: 'PENDING',
      actorId: 'actor',
      notes: 'Cancellation reason',
    };
    const repository = {
      getOrderItemsByOrderId: jest
        .fn()
        .mockResolvedValue([
          { variantId: 'variant', quantity: 2, productName: 'Plant' },
        ]),
      save: jest.fn().mockResolvedValue(undefined),
      createOrderStatusHistory: jest.fn().mockResolvedValue(undefined),
    };
    const payment = {
      synchronize: jest.fn().mockResolvedValue('FAILED'),
    };
    const inventory = {
      releaseOrderReservation: jest.fn().mockResolvedValue(undefined),
    };
    const tx = {} as never;
    const run = () =>
      persistOrderCancellation(
        context,
        repository as never,
        payment as never,
        inventory as never,
        tx,
      );
    return { order, repository, payment, inventory, tx, run };
  }

  it('persists all cancellation effects using the caller transaction', async () => {
    const { order, repository, payment, inventory, tx, run } = setup();
    await run();
    expect(order.paymentStatus).toBe('FAILED');
    expect(payment.synchronize).toHaveBeenCalledWith(
      order,
      'PENDING',
      'cancel',
      tx,
    );
    expect(repository.save).toHaveBeenCalledWith(order, { tx });
    expect(inventory.releaseOrderReservation).toHaveBeenCalledWith(
      [
        {
          variantId: 'variant',
          shopId: 'shop',
          quantity: 2,
          productName: 'Plant',
        },
      ],
      'order',
      'actor',
      tx,
    );
    expect(repository.createOrderStatusHistory).toHaveBeenCalledWith(
      {
        orderId: 'order',
        fromStatus: OrderStatus.PROCESSING,
        toStatus: OrderStatus.CANCELLED,
        notes: 'Cancellation reason',
        changedBy: 'actor',
      },
      { tx },
    );
  });

  it('propagates a payment failure before writing later effects', async () => {
    const { repository, payment, inventory, run } = setup();
    payment.synchronize.mockRejectedValueOnce(new Error('payment failure'));
    await expect(run()).rejects.toThrow('payment failure');
    expect(repository.save).not.toHaveBeenCalled();
    expect(inventory.releaseOrderReservation).not.toHaveBeenCalled();
    expect(repository.createOrderStatusHistory).not.toHaveBeenCalled();
  });

  it('propagates inventory failure without writing status history', async () => {
    const { repository, inventory, run } = setup();
    inventory.releaseOrderReservation.mockRejectedValueOnce(
      new Error('inventory failure'),
    );
    await expect(run()).rejects.toThrow('inventory failure');
    expect(repository.createOrderStatusHistory).not.toHaveBeenCalled();
  });
});
