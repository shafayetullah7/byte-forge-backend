import { ConflictException, Injectable } from '@nestjs/common';
import type Stripe from 'stripe';
import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { SubscriptionInvoiceStatusEnum } from '@/_db/drizzle/enum/subscription-invoice-status.enum';
import type { DrizzleTx } from '@/libs/db/types';
import {
  getSubscriptionPeriodBounds,
  mapStripeSubscriptionToUpsert,
  resolveStripeId,
  stripeUnixToDate,
} from '../stripe-webhook.util';
import { stripeUnitAmountToBdtDecimal } from '@/libs/gateways/stripe/stripe-amount.util';
import { StripeSubscriptionWebhookContextService } from '../stripe-subscription-webhook-context.service';
import { ShopSubscriptionRepository } from '../../../repositories/shop-subscription.repository';
import { SubscriptionInvoiceRepository } from '../../../repositories/subscription-invoice.repository';

@Injectable()
export class CheckoutSessionCompletedHandler {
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
    const session = event.data.object as Stripe.Checkout.Session;
    if (
      session.payment_status !== 'paid' &&
      session.payment_status !== 'no_payment_required'
    ) {
      return;
    }
    const subscriptionId = resolveStripeId(session.subscription);
    if (!subscriptionId) {
      return;
    }

    const subscription = await this.contextService.retrieveShopSubscription(
      subscriptionId,
      shopId,
    );
    const planId = subscription.metadata.planId ?? null;
    if (session.metadata?.planId !== planId) {
      throw new ConflictException('Stripe checkout plan is inconsistent');
    }

    let pendingInvoice =
      await this.subscriptionInvoiceRepository.findByProviderAndExternalId(
        SubscriptionBillingProviderEnum.STRIPE,
        session.id,
        tx,
      );

    const attemptId = session.metadata?.checkoutAttemptId;
    if (!pendingInvoice && attemptId) {
      const attempt = await this.subscriptionInvoiceRepository.findById(
        attemptId,
        tx,
      );
      if (
        !attempt ||
        attempt.shopId !== shopId ||
        attempt.planId !== planId ||
        attempt.provider !== SubscriptionBillingProviderEnum.STRIPE ||
        (attempt.externalId && attempt.externalId !== session.id)
      ) {
        throw new ConflictException('Stripe checkout attempt is inconsistent');
      }
      pendingInvoice = attempt;
    }

    if (
      pendingInvoice &&
      (pendingInvoice.shopId !== shopId || pendingInvoice.planId !== planId)
    ) {
      throw new ConflictException('Stripe checkout attempt is inconsistent');
    }
    if (
      session.currency !== 'bdt' ||
      session.amount_total == null ||
      !Number.isSafeInteger(session.amount_total) ||
      session.amount_total < 0
    ) {
      throw new ConflictException('Invalid Stripe checkout amount or currency');
    }
    await this.shopSubscriptionRepository.applyStripeState(
      shopId,
      mapStripeSubscriptionToUpsert(subscription, planId),
      tx,
      pendingInvoice?.status === SubscriptionInvoiceStatusEnum.PENDING ||
        (pendingInvoice?.status === SubscriptionInvoiceStatusEnum.PAID &&
          !pendingInvoice.externalId),
      true,
    );
    const paidAt = stripeUnixToDate(event.created);
    const amountBdt = stripeUnitAmountToBdtDecimal(session.amount_total);
    const { periodStart, periodEnd } =
      getSubscriptionPeriodBounds(subscription);
    const periodStartDate = stripeUnixToDate(periodStart);
    const periodEndDate = stripeUnixToDate(periodEnd);

    if (pendingInvoice) {
      if (
        pendingInvoice.status === SubscriptionInvoiceStatusEnum.PAID &&
        pendingInvoice.externalId
      ) {
        return;
      }
      const hasPaidInvoice =
        typeof pendingInvoice.metadata?.stripeInvoiceId === 'string';
      await this.subscriptionInvoiceRepository.update(
        pendingInvoice.id,
        {
          externalId: session.id,
          status: SubscriptionInvoiceStatusEnum.PAID,
          ...(hasPaidInvoice
            ? {}
            : {
                amountBdt,
                paidAt,
                periodStart: periodStartDate,
                periodEnd: periodEndDate,
              }),
          metadata: {
            ...pendingInvoice.metadata,
            checkoutSessionId: session.id,
            stripeSubscriptionId: subscription.id,
            checkoutStatus: 'complete',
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
        currency: 'BDT',
        provider: SubscriptionBillingProviderEnum.STRIPE,
        status: SubscriptionInvoiceStatusEnum.PAID,
        externalId: session.id,
        receiptUrl: null,
        periodStart: periodStartDate,
        periodEnd: periodEndDate,
        paidAt,
        metadata: {
          checkoutSessionId: session.id,
          stripeSubscriptionId: subscription.id,
          source: 'stripe_checkout_session_completed',
        },
      },
      tx,
    );
  }
}
