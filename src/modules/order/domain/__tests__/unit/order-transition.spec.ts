import { Order } from '../../order.entity';
import { OrderDomainError } from '../../order.errors';
import { OrderStatus } from '../../order-status';
import { ORDER_STATUS_TRANSITIONS } from '../../order-policy';

function order(status: OrderStatus): Order {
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
    paymentStatus: 'PENDING',
    paymentMethod: 'COD',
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
});
