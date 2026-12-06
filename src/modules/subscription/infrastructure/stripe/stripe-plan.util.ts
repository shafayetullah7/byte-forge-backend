import {
  SubscriptionIntervalEnum,
  type TSubscriptionInterval,
} from '@/_db/drizzle/enum/subscription-interval.enum';
import type Stripe from 'stripe';
import { bdtDecimalToStripeUnitAmount } from '@/libs/gateways/stripe/stripe-amount.util';

export type StripeRecurringInterval = 'month' | 'year';

export type StripePlanPrice = {
  interval: TSubscriptionInterval;
  priceBdt: string;
  stripeProductId: string | null;
};

export function mapPlanIntervalToStripe(
  interval: TSubscriptionInterval,
): StripeRecurringInterval {
  return interval === SubscriptionIntervalEnum.YEAR ? 'year' : 'month';
}

export function stripePriceMatchesPlan<T extends StripePlanPrice>(
  price: Stripe.Price,
  plan: T,
): boolean {
  if (!price.active || !price.recurring) {
    return false;
  }

  const expectedAmount = bdtDecimalToStripeUnitAmount(plan.priceBdt);
  const expectedInterval = mapPlanIntervalToStripe(plan.interval);

  const productId =
    typeof price.product === 'string' ? price.product : price.product?.id;
  return (
    productId === plan.stripeProductId &&
    price.recurring.interval_count === 1 &&
    price.currency === 'bdt' &&
    price.unit_amount === expectedAmount &&
    price.recurring.interval === expectedInterval
  );
}
