import { ConflictException } from '@nestjs/common';
import type { StripeSubscriptionProvider } from '../../infrastructure/providers/stripe-subscription.provider';

export async function assertStripeAgreementResolved(
  subscriptionId: string | null | undefined,
  stripe: StripeSubscriptionProvider,
  conflictMessage: string,
): Promise<void> {
  if (!subscriptionId) return;
  const subscription = await stripe.retrieveSubscription(subscriptionId);
  if (
    subscription.status !== 'canceled' &&
    subscription.status !== 'incomplete_expired'
  ) {
    throw new ConflictException(conflictMessage);
  }
}
