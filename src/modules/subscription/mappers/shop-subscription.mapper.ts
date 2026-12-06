import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { computeStatus, SubscriptionStatus } from '../domain';

export type SubscriptionInvoiceSummary = {
  id: string;
  amountBdt: string;
  currency: string;
  provider: string;
  status: string;
  receiptUrl: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type AdminShopSubscriptionResponse = {
  shopId: string;
  status: string;
  currentPeriodEnd: string | null;
  billingProvider: string;
  planId: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  cancelAtPeriodEnd: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  recentInvoices: SubscriptionInvoiceSummary[];
};

type InvoiceSummaryInput = Omit<
  SubscriptionInvoiceSummary,
  'periodStart' | 'periodEnd' | 'paidAt' | 'createdAt'
> & {
  periodStart: Date | null;
  periodEnd: Date | null;
  paidAt: Date | null;
  createdAt: Date;
};

type AdminSubscriptionInput = Omit<
  AdminShopSubscriptionResponse,
  | 'shopId'
  | 'status'
  | 'recentInvoices'
  | 'currentPeriodEnd'
  | 'createdAt'
  | 'updatedAt'
> & {
  currentPeriodEnd: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export function toSubscriptionInvoiceSummary(
  row: InvoiceSummaryInput,
): SubscriptionInvoiceSummary {
  return {
    id: row.id,
    amountBdt: row.amountBdt,
    currency: row.currency,
    provider: row.provider,
    status: row.status,
    receiptUrl: row.receiptUrl ?? null,
    periodStart: row.periodStart?.toISOString() ?? null,
    periodEnd: row.periodEnd?.toISOString() ?? null,
    paidAt: row.paidAt?.toISOString() ?? null,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAdminShopSubscriptionResponse(
  shopId: string,
  subscription: AdminSubscriptionInput | null,
  invoices: InvoiceSummaryInput[],
  now: Date = new Date(),
): AdminShopSubscriptionResponse {
  if (!subscription) {
    return {
      shopId,
      status: SubscriptionStatus.NONE,
      currentPeriodEnd: null,
      billingProvider: SubscriptionBillingProviderEnum.NONE,
      planId: null,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      cancelAtPeriodEnd: false,
      createdAt: null,
      updatedAt: null,
      recentInvoices: invoices.map(toSubscriptionInvoiceSummary),
    };
  }

  return {
    shopId,
    status: computeStatus(subscription.currentPeriodEnd, now),
    currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
    billingProvider: subscription.billingProvider,
    planId: subscription.planId ?? null,
    stripeCustomerId: subscription.stripeCustomerId ?? null,
    stripeSubscriptionId: subscription.stripeSubscriptionId ?? null,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    createdAt: subscription.createdAt.toISOString(),
    updatedAt: subscription.updatedAt.toISOString(),
    recentInvoices: invoices.map(toSubscriptionInvoiceSummary),
  };
}
