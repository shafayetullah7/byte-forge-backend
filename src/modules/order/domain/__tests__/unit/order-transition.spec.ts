import { Order } from '../../order.entity';
import { OrderDomainError } from '../../order.errors';
import { OrderStatus } from '../../order-status';
import { ORDER_STATUS_TRANSITIONS } from '../../order-policy';

function order(
  status: OrderStatus,
  paymentMethod = 'COD',
  paymentStatus = 'PENDING',
): Order {
  return new Order({
    id: 'order',
    orderNumber: 'BF-2026-12-0001',
    userId: 'buyer',
    shopId: 'shop',
    groupId: null,
    status,
    subtotal: '10.00',
    shippingCost: '0.00',
    tax: '0.00',
    total: '10.00',
    paymentStatus,
    paymentMethod,
    paymentMethodId: null,
    notes: null,
    cancelledAt: null,
    cancelledReason: null,
    buyerDeliveryConfirmedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

describe('order transition policy', () => {
  it.each(Object.values(OrderStatus))(
    'enforces the transition graph from %s',
    (from) => {
      for (const to of Object.values(OrderStatus)) {
        const entity = order(from);
        if (ORDER_STATUS_TRANSITIONS[from].includes(to)) {
          expect(() => entity.transitionTo(to)).not.toThrow();
          expect(entity.status).toBe(to);
        } else {
          expect(() => entity.transitionTo(to)).toThrow(OrderDomainError);
          expect(entity.status).toBe(from);
        }
      }
    },
  );

  it('prevents sellers from bypassing the dedicated expiry workflow', () => {
    const entity = order(OrderStatus.PENDING_PAYMENT);
    expect(() => entity.updateStatusBySeller(OrderStatus.EXPIRED)).toThrow(
      OrderDomainError,
    );
    expect(entity.status).toBe(OrderStatus.PENDING_PAYMENT);
  });

  it('requires dedicated cancellation and shipment workflows', () => {
    expect(() =>
      order(OrderStatus.CONFIRMED).updateStatusBySeller(OrderStatus.SHIPPED),
    ).toThrow(OrderDomainError);
    expect(() =>
      order(OrderStatus.PROCESSING).updateStatusBySeller(OrderStatus.CANCELLED),
    ).toThrow(OrderDomainError);
  });

  it('does not ship an unpaid online order', () => {
    const entity = order(OrderStatus.CONFIRMED, 'CARD');
    expect(() => entity.markShipped()).toThrow(OrderDomainError);
    expect(entity.status).toBe(OrderStatus.CONFIRMED);
  });

  it('does not complete an unpaid online order', () => {
    const entity = order(OrderStatus.DELIVERED, 'CARD');
    expect(() => entity.complete()).toThrow(OrderDomainError);
    expect(entity.status).toBe(OrderStatus.DELIVERED);
  });

  it('completes valid COD payment on completion', () => {
    const entity = order(OrderStatus.DELIVERED);
    entity.complete();
    expect(entity.status).toBe(OrderStatus.COMPLETED);
    expect(entity.paymentStatus).toBe('COMPLETED');
  });

  it('prevents cancellation of paid orders without refund handling', () => {
    const entity = order(OrderStatus.PROCESSING, 'CARD', 'COMPLETED');
    expect(() => entity.cancelByBuyer()).toThrow(OrderDomainError);
    expect(() => entity.cancelBySeller()).toThrow(OrderDomainError);
    expect(entity.status).toBe(OrderStatus.PROCESSING);
  });

  it('allows cancellation once an online payment has been refunded', () => {
    const entity = order(OrderStatus.PROCESSING, 'CARD', 'REFUNDED');
    entity.cancelBySeller();
    expect(entity.status).toBe(OrderStatus.CANCELLED);
    expect(entity.paymentStatus).toBe('REFUNDED');
  });
});
