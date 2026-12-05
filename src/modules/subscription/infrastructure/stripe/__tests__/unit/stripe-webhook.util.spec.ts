import {
  mapStripeSubscriptionToUpsert,
  stripeUnixToDate,
  isSubscriptionStripeMetadata,
} from '../../../../infrastructure/stripe/stripe-webhook.util';
import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { SubscriptionStatus } from '../../../../domain/subscription-status';

describe('stripe-webhook.util', () => {
  it('detects subscription domain metadata', () => {
    expect(isSubscriptionStripeMetadata({ domain: 'subscription' })).toBe(true);
    expect(isSubscriptionStripeMetadata({ domain: 'order' })).toBe(false);
  });

  it('maps Stripe subscription period to shop upsert input', () => {
    const upsert = mapStripeSubscriptionToUpsert(
      {
        id: 'sub_123',
        status: 'active',
        customer: 'cus_123',
        cancel_at_period_end: true,
        metadata: {
          domain: 'subscription',
          shopId: 'shop-1',
          planId: 'plan-1',
        },
        items: {
          data: [
            {
              current_period_end: 1_893_456_000,
              current_period_start: 1_892_803_200,
            },
          ],
        },
      } as never,
      'plan-1',
    );

    expect(upsert.billingProvider).toBe(SubscriptionBillingProviderEnum.STRIPE);
    expect(upsert.stripeSubscriptionId).toBe('sub_123');
    expect(upsert.cancelAtPeriodEnd).toBe(true);
    expect(upsert.status).toBe(SubscriptionStatus.ACTIVE);
    expect(upsert.currentPeriodEnd).toEqual(stripeUnixToDate(1_893_456_000));
  });

  it.each(['incomplete', 'past_due', 'unpaid', 'paused', 'canceled'])(
    'does not grant access for %s subscriptions',
    (status) => {
      const now = new Date('2026-12-01T00:00:00Z');
      const result = mapStripeSubscriptionToUpsert(
        {
          id: 'sub_old',
          status,
          customer: 'cus_old',
          cancel_at_period_end: false,
          items: { data: [] },
        } as never,
        'plan',
        now,
      );
      expect(result.status).toBe(SubscriptionStatus.EXPIRED);
      expect(result.currentPeriodEnd).toEqual(now);
    },
  );
});
