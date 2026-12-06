import { toSubscriptionPlanResponse } from '../../subscription-plan.mapper';
import { toSellerSubscriptionResponse } from '../../seller-subscription.mapper';
import { toSubscriptionInvoiceSummary } from '../../shop-subscription.mapper';

describe('subscription read contracts', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');

  it('maps nullable prior Stripe price IDs to an empty list', () => {
    const result = toSubscriptionPlanResponse({
      id: 'plan',
      name: 'Monthly',
      description: null,
      interval: 'MONTH',
      priceBdt: '499.00',
      isActiveForNew: true,
      isRetired: false,
      stripeProductId: null,
      stripePriceId: null,
      previousStripePriceIds: null,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    });
    expect(result.previousStripePriceIds).toEqual([]);
    expect(result.createdAt).toBe(now.toISOString());
  });

  it('keeps exact-expiry subscriptions inactive', () => {
    const result = toSellerSubscriptionResponse(
      {
        currentPeriodEnd: now,
        billingProvider: 'STRIPE',
        cancelAtPeriodEnd: false,
      },
      [],
      now,
    );
    expect(result.active).toBe(false);
    expect(result.status).toBe('EXPIRED');
  });

  it('preserves invoice null values and date serialization', () => {
    const result = toSubscriptionInvoiceSummary({
      id: 'invoice',
      amountBdt: '499.00',
      currency: 'BDT',
      provider: 'STRIPE',
      status: 'PENDING',
      receiptUrl: null,
      periodStart: null,
      periodEnd: null,
      paidAt: null,
      metadata: null,
      createdAt: now,
    });
    expect(result.paidAt).toBeNull();
    expect(result.metadata).toBeNull();
    expect(result.createdAt).toBe(now.toISOString());
  });
});
