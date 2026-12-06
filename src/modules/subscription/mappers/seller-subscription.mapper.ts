import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { computeStatus, SubscriptionStatus } from '../domain';
import type { SubscriptionPlanResponse } from './subscription-plan.mapper';

export type SellerSubscriptionResponse = {
  status: string;
  active: boolean;
  currentPeriodEnd: string | null;
  billingProvider: string;
  cancelAtPeriodEnd: boolean;
  availablePlans: SubscriptionPlanResponse[];
};

export function toSellerSubscriptionResponse(
  subscription: {
    currentPeriodEnd: Date | null;
    billingProvider: string;
    cancelAtPeriodEnd: boolean;
  } | null,
  availablePlans: SubscriptionPlanResponse[],
  now: Date = new Date(),
): SellerSubscriptionResponse {
  if (!subscription) {
    return {
      status: SubscriptionStatus.NONE,
      active: false,
      currentPeriodEnd: null,
      billingProvider: SubscriptionBillingProviderEnum.NONE,
      cancelAtPeriodEnd: false,
      availablePlans,
    };
  }

  const status = computeStatus(subscription.currentPeriodEnd, now);
  return {
    status,
    active: status === SubscriptionStatus.ACTIVE,
    currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
    billingProvider: subscription.billingProvider,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    availablePlans,
  };
}
