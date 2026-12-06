import { BadRequestException, Injectable } from '@nestjs/common';
import type Stripe from 'stripe';
import type { TSubscriptionPlan } from '@/_db/drizzle/schema/subscription/subscription-plans.schema';
import { stripePriceMatchesPlan } from '../stripe/stripe-plan.util';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { StripeClientService } from '@/libs/gateways/stripe/stripe-client.service';

export type CreateStripeSubscriptionCheckoutInput = {
  shopId: string;
  planId: string;
  stripePriceId: string;
  stripeCustomerId?: string | null;
  customerEmail?: string | null;
  checkoutAttemptId?: string;
};

export type StripeSubscriptionCheckoutResult = {
  url: string;
  sessionId: string;
};

const CHECKOUT_METADATA_DOMAIN = 'subscription';

@Injectable()
export class StripeSubscriptionProvider {
  constructor(
    private readonly stripeClientService: StripeClientService,
    private readonly appConfig: AppConfigService,
  ) {}

  async assertPriceMatchesPlan(
    plan: TSubscriptionPlan & { stripePriceId: string },
  ): Promise<void> {
    const stripe = this.stripeClientService.requireConfigured();
    const price = await stripe.prices.retrieve(plan.stripePriceId);
    if (!stripePriceMatchesPlan(price, plan)) {
      throw new BadRequestException(
        'Subscription plan must be synced to Stripe',
      );
    }
  }

  async createSubscriptionCheckoutSession(
    input: CreateStripeSubscriptionCheckoutInput,
  ): Promise<StripeSubscriptionCheckoutResult> {
    const stripe = this.stripeClientService.requireConfigured();
    const frontendUrl = this.getFrontendUrl();
    const metadata = {
      shopId: input.shopId,
      planId: input.planId,
      domain: CHECKOUT_METADATA_DOMAIN,
      ...(input.checkoutAttemptId
        ? { checkoutAttemptId: input.checkoutAttemptId }
        : {}),
    };

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      line_items: [{ price: input.stripePriceId, quantity: 1 }],
      success_url: `${frontendUrl}/app/seller/subscription?checkout=success`,
      cancel_url: `${frontendUrl}/app/seller/subscription?checkout=cancel`,
      metadata,
      subscription_data: { metadata },
      ...(input.stripeCustomerId
        ? { customer: input.stripeCustomerId }
        : input.customerEmail
          ? { customer_email: input.customerEmail }
          : {}),
    };
    const session = await stripe.checkout.sessions.create(
      params,
      input.checkoutAttemptId
        ? { idempotencyKey: `subscription-checkout-${input.checkoutAttemptId}` }
        : undefined,
    );

    if (!session.url) {
      throw new Error('Stripe Checkout session did not return a URL');
    }

    return {
      url: session.url,
      sessionId: session.id,
    };
  }

  async retrieveCheckoutSession(
    sessionId: string,
  ): Promise<Stripe.Checkout.Session> {
    const stripe = this.stripeClientService.requireConfigured();
    return stripe.checkout.sessions.retrieve(sessionId);
  }

  async retrieveSubscription(
    stripeSubscriptionId: string,
  ): Promise<Stripe.Subscription> {
    const stripe = this.stripeClientService.requireConfigured();
    return stripe.subscriptions.retrieve(stripeSubscriptionId, {
      expand: ['items.data'],
    });
  }

  async createBillingPortalSession(
    stripeCustomerId: string,
  ): Promise<{ url: string }> {
    const stripe = this.stripeClientService.requireConfigured();
    const frontendUrl = this.getFrontendUrl();

    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${frontendUrl}/app/seller/subscription`,
    });

    return { url: session.url };
  }

  private getFrontendUrl(): string {
    return (this.appConfig.frontendUrl ?? '').replace(/\/$/, '');
  }
}
