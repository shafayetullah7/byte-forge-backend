import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  toSubscriptionCouponResponse,
  type SubscriptionCouponResponse,
} from '../../mappers/subscription-coupon.mapper';
import { SubscriptionCouponRepository } from '../../repositories/subscription-coupon.repository';

@Injectable()
export class DeactivateSubscriptionCouponCommand {
  constructor(
    private readonly subscriptionCouponRepository: SubscriptionCouponRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(id: string): Promise<SubscriptionCouponResponse> {
    return this.db.transaction(async (tx) => {
      await this.subscriptionCouponRepository.lockCatalog(tx);
      const existing = await this.subscriptionCouponRepository.findById(
        id,
        tx,
        true,
      );
      if (!existing) {
        throw new NotFoundException('Subscription coupon not found');
      }

      if (!existing.isActive) return toSubscriptionCouponResponse(existing);
      const row = await this.subscriptionCouponRepository.deactivate(id, tx);
      if (!row) {
        throw new NotFoundException('Subscription coupon not found');
      }

      return toSubscriptionCouponResponse(row);
    });
  }
}
