import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { SubscriptionInvoiceStatusEnum } from '@/_db/drizzle/enum/subscription-invoice-status.enum';
import { findUserEmail } from '@/modules/user/application/queries/user-email.query';
import {
  assertCanRedeemCoupon,
  SubscriptionAlreadyActiveError,
  SubscriptionDomainError,
} from '../../domain';
import { assertStripeAgreementResolved } from '../utils/assert-stripe-agreement-resolved';
import type { CreateSellerSubscriptionCheckoutDto } from '../../controllers/dto/create-seller-subscription-checkout.dto';
import { StripeSubscriptionProvider } from '../../infrastructure/providers/stripe-subscription.provider';
import {
  toSellerSubscriptionCheckoutResponse,
  type SellerSubscriptionCheckoutResponse,
} from '../../mappers/seller-subscription-checkout.mapper';
import { ShopSubscriptionRepository } from '../../repositories/shop-subscription.repository';
import { SubscriptionInvoiceRepository } from '../../repositories/subscription-invoice.repository';
import { SubscriptionPlanRepository } from '../../repositories/subscription-plan.repository';
import type { DrizzleTx } from '@/libs/db/types';

// Keep retries inside Stripe's minimum idempotency-key retention window.
const CHECKOUT_RETRY_LIMIT_MS = 23 * 60 * 60 * 1000;

type CheckoutPlan = NonNullable<
  Awaited<ReturnType<SubscriptionPlanRepository['findById']>>
>;
type CheckoutInvoice = NonNullable<
  Awaited<ReturnType<SubscriptionInvoiceRepository['findById']>>
>;

type CheckoutReady = { checkout: SellerSubscriptionCheckoutResponse };
type CheckoutIntent = { invoiceId: string };
type PreparedCheckout = CheckoutReady | CheckoutIntent;

@Injectable()
export class CreateSellerSubscriptionCheckoutCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopSubscriptionRepository: ShopSubscriptionRepository,
    private readonly subscriptionPlanRepository: SubscriptionPlanRepository,
    private readonly subscriptionInvoiceRepository: SubscriptionInvoiceRepository,
    private readonly stripeSubscriptionProvider: StripeSubscriptionProvider,
  ) {}

  async execute(
    shopId: string,
    userId: string,
    dto: CreateSellerSubscriptionCheckoutDto,
  ): Promise<SellerSubscriptionCheckoutResponse> {
    const sellerEmail = await findUserEmail(this.db, userId);

    try {
      const prepared = await this.db.transaction(
        async (tx): Promise<PreparedCheckout> => {
          await this.shopSubscriptionRepository.acquireShopLock(shopId, tx);
          const plan = await this.loadPlan(dto.planId, tx);
          const existing = await this.assertCheckoutAllowed(shopId, tx);
          const pending = await this.resolvePendingCheckout(shopId, plan, tx);
          if (pending) return pending;

          const input = this.checkoutInput(shopId, plan, existing, sellerEmail);
          const invoice = await this.subscriptionInvoiceRepository.create(
            {
              shopId,
              planId: plan.id,
              amountBdt: plan.priceBdt,
              currency: 'BDT',
              provider: SubscriptionBillingProviderEnum.STRIPE,
              status: SubscriptionInvoiceStatusEnum.PENDING,
              metadata: {
                planId: plan.id,
                stripePriceId: plan.stripePriceId,
                inputHash: this.inputHash(input),
                checkoutStatus: 'creating',
                source: 'seller_stripe_checkout',
              },
            },
            tx,
          );
          return { invoiceId: invoice.id };
        },
      );
      if ('checkout' in prepared) return prepared.checkout;

      // Commit the intent before contacting Stripe. A retry uses the same
      // invoice ID as its idempotency key even after a local write failure.
      return await this.db.transaction(async (tx) => {
        await this.shopSubscriptionRepository.acquireShopLock(shopId, tx);
        const invoice = await this.subscriptionInvoiceRepository.findById(
          prepared.invoiceId,
          tx,
        );
        if (
          !invoice ||
          invoice.shopId !== shopId ||
          invoice.status !== SubscriptionInvoiceStatusEnum.PENDING
        ) {
          throw new ConflictException('Checkout attempt is no longer pending');
        }
        const plan = await this.loadPlan(dto.planId, tx);
        const existing = await this.assertCheckoutAllowed(shopId, tx);
        if (invoice.externalId) {
          return this.requireOpenCheckout(invoice, plan);
        }
        const input = this.checkoutInput(shopId, plan, existing, sellerEmail);
        if (
          invoice.metadata?.inputHash !== this.inputHash(input) ||
          Date.now() - invoice.createdAt.getTime() >= CHECKOUT_RETRY_LIMIT_MS
        ) {
          throw new ConflictException(
            'Checkout attempt requires reconciliation',
          );
        }
        const checkout =
          await this.stripeSubscriptionProvider.createSubscriptionCheckoutSession(
            { ...input, checkoutAttemptId: invoice.id },
          );
        const updated = await this.subscriptionInvoiceRepository.update(
          invoice.id,
          {
            externalId: checkout.sessionId,
            metadata: {
              ...invoice.metadata,
              checkoutSessionId: checkout.sessionId,
              checkoutStatus: 'open',
            },
          },
          tx,
        );
        if (!updated) {
          throw new ConflictException('Checkout attempt disappeared');
        }
        return toSellerSubscriptionCheckoutResponse(checkout);
      });
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      if (error instanceof SubscriptionAlreadyActiveError) {
        throw new ConflictException(error.message);
      }
      if (error instanceof SubscriptionDomainError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private assertPlanAvailableForCheckout(
    plan: CheckoutPlan | null,
    planId: string,
  ): asserts plan is CheckoutPlan & { stripePriceId: string } {
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    if (!plan.isActiveForNew || plan.isRetired) {
      throw new BadRequestException(
        'Subscription plan is not available for new purchases',
      );
    }

    if (!plan.stripePriceId) {
      throw new BadRequestException(
        `Subscription plan '${planId}' is not synced to Stripe yet`,
      );
    }
  }

  private async loadPlan(planId: string, tx: DrizzleTx) {
    const plan = await this.subscriptionPlanRepository.findById(
      planId,
      tx,
      'share',
    );
    this.assertPlanAvailableForCheckout(plan, planId);
    await this.stripeSubscriptionProvider.assertPriceMatchesPlan(plan);
    return plan;
  }

  private async assertCheckoutAllowed(shopId: string, tx: DrizzleTx) {
    const existing = await this.shopSubscriptionRepository.findByShopId(
      shopId,
      tx,
    );
    assertCanRedeemCoupon(existing?.currentPeriodEnd ?? null);
    await assertStripeAgreementResolved(
      existing?.stripeSubscriptionId,
      this.stripeSubscriptionProvider,
      'Resolve the existing Stripe subscription before starting checkout',
    );
    return existing;
  }

  private checkoutInput(
    shopId: string,
    plan: CheckoutPlan & { stripePriceId: string },
    existing: Awaited<ReturnType<ShopSubscriptionRepository['findByShopId']>>,
    sellerEmail: string | null,
  ) {
    const stripeCustomerId = existing?.stripeCustomerId ?? null;
    return {
      shopId,
      planId: plan.id,
      stripePriceId: plan.stripePriceId,
      stripeCustomerId,
      customerEmail: stripeCustomerId ? null : sellerEmail,
    };
  }

  private inputHash(
    input: ReturnType<CreateSellerSubscriptionCheckoutCommand['checkoutInput']>,
  ): string {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex');
  }

  private async resolvePendingCheckout(
    shopId: string,
    plan: CheckoutPlan & { stripePriceId: string },
    tx: DrizzleTx,
  ): Promise<PreparedCheckout | null> {
    const pending =
      await this.subscriptionInvoiceRepository.findPendingStripeCheckouts(
        shopId,
        tx,
      );
    let reusable: PreparedCheckout | null = null;
    for (const invoice of pending) {
      if (invoice.shopId !== shopId) {
        throw new ConflictException('Checkout attempt requires reconciliation');
      }
      let candidate: PreparedCheckout;
      if (invoice.externalId) {
        const session =
          await this.stripeSubscriptionProvider.retrieveCheckoutSession(
            invoice.externalId,
          );
        this.assertSessionIdentity(invoice, session);
        if (session.status === 'expired') {
          await this.subscriptionInvoiceRepository.update(
            invoice.id,
            { status: SubscriptionInvoiceStatusEnum.VOID },
            tx,
          );
          continue;
        }
        this.assertSessionReusable(invoice, plan, session);
        candidate = {
          checkout: toSellerSubscriptionCheckoutResponse({
            url: session.url!,
            sessionId: session.id,
          }),
        };
      } else {
        if (
          invoice.planId !== plan.id ||
          invoice.metadata?.stripePriceId !== plan.stripePriceId ||
          typeof invoice.metadata?.inputHash !== 'string'
        ) {
          throw new ConflictException(
            'Checkout attempt requires reconciliation',
          );
        }
        candidate = { invoiceId: invoice.id };
      }
      if (reusable) {
        throw new ConflictException(
          'Multiple Stripe checkouts require reconciliation',
        );
      }
      reusable = candidate;
    }
    return reusable;
  }

  private async requireOpenCheckout(
    invoice: CheckoutInvoice,
    plan: CheckoutPlan & { stripePriceId: string },
  ): Promise<SellerSubscriptionCheckoutResponse> {
    const session =
      await this.stripeSubscriptionProvider.retrieveCheckoutSession(
        invoice.externalId!,
      );
    this.assertSessionIdentity(invoice, session);
    this.assertSessionReusable(invoice, plan, session);
    return toSellerSubscriptionCheckoutResponse({
      url: session.url!,
      sessionId: session.id,
    });
  }

  private assertSessionIdentity(
    invoice: CheckoutInvoice,
    session: Awaited<
      ReturnType<StripeSubscriptionProvider['retrieveCheckoutSession']>
    >,
  ): void {
    const metadata = session.metadata;
    if (
      session.id !== invoice.externalId ||
      session.mode !== 'subscription' ||
      metadata?.domain !== 'subscription' ||
      metadata.shopId !== invoice.shopId ||
      metadata.planId !== invoice.planId ||
      (metadata.checkoutAttemptId !== undefined &&
        metadata.checkoutAttemptId !== invoice.id) ||
      (typeof invoice.metadata?.inputHash === 'string' &&
        metadata.checkoutAttemptId !== invoice.id)
    ) {
      throw new ConflictException('Checkout attempt requires reconciliation');
    }
  }

  private assertSessionReusable(
    invoice: CheckoutInvoice,
    plan: CheckoutPlan & { stripePriceId: string },
    session: Awaited<
      ReturnType<StripeSubscriptionProvider['retrieveCheckoutSession']>
    >,
  ): void {
    if (session.status !== 'open' || !session.url) {
      throw new ConflictException('Resolve the existing Stripe checkout first');
    }
    if (
      invoice.planId !== plan.id ||
      invoice.metadata?.stripePriceId !== plan.stripePriceId
    ) {
      throw new ConflictException(
        'A checkout for a different or older plan price is still open',
      );
    }
  }
}
