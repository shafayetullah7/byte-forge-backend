import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type Stripe from 'stripe';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { TSubscriptionInterval } from '@/_db/drizzle/enum/subscription-interval.enum';
import { StripeClientService } from '@/libs/gateways/stripe/stripe-client.service';
import { bdtDecimalToStripeUnitAmount } from '@/libs/gateways/stripe/stripe-amount.util';
import {
  mapPlanIntervalToStripe,
  stripePriceMatchesPlan,
} from '../../infrastructure/stripe/stripe-plan.util';
import {
  toSubscriptionPlanResponse,
  type SubscriptionPlanResponse,
} from '../../mappers/subscription-plan.mapper';
import { SubscriptionPlanRepository } from '../../repositories/subscription-plan.repository';

function syncKey(kind: string, values: unknown): string {
  const hash = createHash('sha256')
    .update(JSON.stringify(values))
    .digest('hex');
  return `subscription-plan-${kind}-${hash}`;
}

@Injectable()
export class SyncPlanToStripeCommand {
  constructor(
    private readonly subscriptionPlanRepository: SubscriptionPlanRepository,
    private readonly stripeClientService: StripeClientService,
    private readonly db: DrizzleService,
  ) {}

  async execute(planId: string): Promise<SubscriptionPlanResponse> {
    const stripe = this.stripeClientService.requireConfigured();
    const synced = await this.db.transaction(async (tx) => {
      const plan = await this.subscriptionPlanRepository.findById(
        planId,
        tx,
        'update',
      );
      if (!plan) {
        throw new NotFoundException('Subscription plan not found');
      }
      if (plan.isRetired) {
        throw new BadRequestException('Retired plans cannot be synced');
      }

      const productId = await this.ensureStripeProduct(stripe, plan);
      const existingPrice = plan.stripePriceId
        ? await stripe.prices.retrieve(plan.stripePriceId)
        : null;

      if (
        existingPrice &&
        stripePriceMatchesPlan(existingPrice, {
          ...plan,
          stripeProductId: productId,
        })
      ) {
        return plan;
      }

      const priceParams: Stripe.PriceCreateParams = {
        product: productId,
        currency: 'bdt',
        unit_amount: bdtDecimalToStripeUnitAmount(plan.priceBdt),
        recurring: { interval: mapPlanIntervalToStripe(plan.interval) },
        metadata: {
          byteForgePlanId: plan.id,
          interval: plan.interval,
        },
      };
      const price = await stripe.prices.create(priceParams, {
        idempotencyKey: syncKey('price', [plan.stripePriceId, priceParams]),
      });
      const previous = new Set(plan.previousStripePriceIds ?? []);
      if (plan.stripePriceId) previous.add(plan.stripePriceId);
      previous.delete(price.id);

      const updated = await this.subscriptionPlanRepository.update(
        planId,
        {
          stripeProductId: productId,
          stripePriceId: price.id,
          previousStripePriceIds: [...previous],
        },
        tx,
      );
      if (!updated) {
        throw new NotFoundException('Subscription plan not found');
      }
      return updated;
    });

    // Archive only after the replacement mapping is durable. A failed archive
    // can be retried by syncing the same plan again.
    for (const previousId of new Set(synced.previousStripePriceIds ?? [])) {
      if (previousId !== synced.stripePriceId) {
        await stripe.prices.update(previousId, { active: false });
      }
    }
    return toSubscriptionPlanResponse(synced);
  }

  private async ensureStripeProduct(
    stripe: Stripe,
    plan: {
      id: string;
      name: string;
      description: string | null;
      interval: TSubscriptionInterval;
      stripeProductId: string | null;
    },
  ): Promise<string> {
    if (plan.stripeProductId) return plan.stripeProductId;

    const params: Stripe.ProductCreateParams = {
      name: plan.name,
      description: plan.description ?? undefined,
      metadata: { byteForgePlanId: plan.id, interval: plan.interval },
    };
    const product = await stripe.products.create(params, {
      idempotencyKey: syncKey('product', params),
    });
    return product.id;
  }
}
