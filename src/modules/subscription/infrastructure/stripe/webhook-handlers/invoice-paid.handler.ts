import { ConflictException, Injectable } from '@nestjs/common';
import type Stripe from 'stripe';
import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { SubscriptionInvoiceStatusEnum } from '@/_db/drizzle/enum/subscription-invoice-status.enum';
import type { DrizzleTx } from '@/libs/db/types';
import {
  getSubscriptionPeriodBounds,
  mapStripeSubscriptionToUpsert,
  resolveInvoiceSubscriptionId,
  stripeInvoiceAmountBdt,
  stripeUnixToDate,
} from '../stripe-webhook.util';
import { StripeSubscriptionWebhookContextService } from '../stripe-subscription-webhook-context.service';
import { ShopSubscriptionRepository } from '../../../repositories/shop-subscription.repository';
import { SubscriptionInvoiceRepository } from '../../../repositories/subscription-invoice.repository';

@Injectable()
export class InvoicePaidHandler {
  constructor(
    private readonly contextService: StripeSubscriptionWebhookContextService,
    private readonly shopSubscriptionRepository: ShopSubscriptionRepository,
    private readonly subscriptionInvoiceRepository: SubscriptionInvoiceRepository,
  ) {}

  async handle(
    event: Stripe.Event,
    shopId: string,
    tx: DrizzleTx,
  ): Promise<void> {
    const invoice = event.data.object as Stripe.Invoice;
    if (invoice.status !== 'paid') {
      throw new ConflictException('Stripe invoice is not paid');
    }
    const amountBdt = stripeInvoiceAmountBdt(invoice);
    const subscriptionId = resolveInvoiceSubscriptionId(invoice);
    if (!subscriptionId) {
      return;
    }

    const subscription = await this.contextService.retrieveShopSubscription(
      subscriptionId,
      shopId,
    );
    const planId = subscription.metadata.planId ?? null;
    const eventPlanId = this.contextService.resolvePlanIdFromEvent(event);
    if (eventPlanId && eventPlanId !== planId) {
      throw new ConflictException('Stripe invoice plan is inconsistent');
    }

    const existing =
      await this.subscriptionInvoiceRepository.findByProviderAndExternalId(
        SubscriptionBillingProviderEnum.STRIPE,
        invoice.id,
        tx,
      );
    if (existing) {
      if (existing.shopId !== shopId) {
        throw new ConflictException('Stripe invoice belongs to another shop');
      }
      return;
    }

    const paidAt = invoice.status_transitions?.paid_at
      ? stripeUnixToDate(invoice.status_transitions.paid_at)
      : new Date();
    const { periodStart, periodEnd } =
      getSubscriptionPeriodBounds(subscription);

    const attemptId = subscription.metadata.checkoutAttemptId;
    const attempt =
      invoice.billing_reason === 'subscription_create' && attemptId
        ? await this.subscriptionInvoiceRepository.findById(attemptId, tx)
        : null;
    if (
      attempt &&
      (attempt.shopId !== shopId ||
        attempt.planId !== planId ||
        attempt.provider !== SubscriptionBillingProviderEnum.STRIPE)
    ) {
      throw new ConflictException(
        'Stripe invoice checkout attempt is inconsistent',
      );
    }
    const recordedInvoiceId = attempt?.metadata?.stripeInvoiceId;
    if (recordedInvoiceId && recordedInvoiceId !== invoice.id) {
      throw new ConflictException(
        'Checkout attempt already has another Stripe invoice',
      );
    }
    await this.shopSubscriptionRepository.applyStripeState(
      shopId,
      mapStripeSubscriptionToUpsert(subscription, planId),
      tx,
      attempt?.status === SubscriptionInvoiceStatusEnum.PENDING,
      true,
    );
    if (attempt) {
      if (recordedInvoiceId === invoice.id) return;
      await this.subscriptionInvoiceRepository.update(
        attempt.id,
        {
          status: SubscriptionInvoiceStatusEnum.PAID,
          amountBdt,
          paidAt,
          receiptUrl: invoice.hosted_invoice_url ?? null,
          periodStart: stripeUnixToDate(invoice.period_start ?? periodStart),
          periodEnd: stripeUnixToDate(invoice.period_end ?? periodEnd),
          metadata: {
            ...attempt.metadata,
            stripeInvoiceId: invoice.id,
            stripeSubscriptionId: subscription.id,
          },
        },
        tx,
      );
      return;
    }

    await this.subscriptionInvoiceRepository.create(
      {
        shopId,
        planId,
        amountBdt,
        currency: (invoice.currency ?? 'bdt').toUpperCase(),
        provider: SubscriptionBillingProviderEnum.STRIPE,
        status: SubscriptionInvoiceStatusEnum.PAID,
        externalId: invoice.id,
        receiptUrl: invoice.hosted_invoice_url ?? null,
        periodStart: invoice.period_start
          ? stripeUnixToDate(invoice.period_start)
          : stripeUnixToDate(periodStart),
        periodEnd: invoice.period_end
          ? stripeUnixToDate(invoice.period_end)
          : stripeUnixToDate(periodEnd),
        paidAt,
        metadata: {
          stripeInvoiceId: invoice.id,
          stripeSubscriptionId: subscription.id,
          source: 'stripe_invoice_paid',
        },
      },
      tx,
    );
  }
}
