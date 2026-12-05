import { ConflictException } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import type { TShopSubscription } from '@/_db/drizzle/schema/subscription/shop-subscriptions.schema';
import type { StripeSubscriptionProvider } from '../../infrastructure/providers/stripe-subscription.provider';
import type { SubscriptionInvoiceRepository } from '../../repositories/subscription-invoice.repository';

/** Call only after acquiring the per-shop subscription lock. */
export async function assertLocalGrantAllowed(
  shopId: string,
  existing: TShopSubscription | null,
  invoices: SubscriptionInvoiceRepository,
  stripe: StripeSubscriptionProvider,
  tx: DrizzleTx,
): Promise<void> {
  const pending = await invoices.findPendingStripeCheckouts(shopId, tx);
  for (const invoice of pending) {
    if (!invoice.externalId) {
      throw new ConflictException(
        'Pending Stripe checkout requires reconciliation',
      );
    }
    const session = await stripe.retrieveCheckoutSession(invoice.externalId);
    if (session.status !== 'expired') {
      throw new ConflictException(
        'Resolve the pending Stripe checkout before granting a subscription',
      );
    }
  }

  if (existing?.stripeSubscriptionId) {
    const subscription = await stripe.retrieveSubscription(
      existing.stripeSubscriptionId,
    );
    if (
      subscription.status !== 'canceled' &&
      subscription.status !== 'incomplete_expired'
    ) {
      throw new ConflictException(
        'Resolve the Stripe subscription before granting a local subscription',
      );
    }
  }
}
