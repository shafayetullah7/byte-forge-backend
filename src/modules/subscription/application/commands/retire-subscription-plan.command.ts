import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  toSubscriptionPlanResponse,
  type SubscriptionPlanResponse,
} from '../../mappers/subscription-plan.mapper';
import { SubscriptionPlanRepository } from '../../repositories/subscription-plan.repository';

@Injectable()
export class RetireSubscriptionPlanCommand {
  constructor(
    private readonly subscriptionPlanRepository: SubscriptionPlanRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(id: string): Promise<SubscriptionPlanResponse> {
    return this.db.transaction(async (tx) => {
      const existing = await this.subscriptionPlanRepository.findById(
        id,
        tx,
        'update',
      );
      if (!existing) {
        throw new NotFoundException('Subscription plan not found');
      }

      if (existing.isRetired && !existing.isActiveForNew) {
        return toSubscriptionPlanResponse(existing);
      }
      const row = await this.subscriptionPlanRepository.retire(id, tx);
      if (!row) {
        throw new NotFoundException('Subscription plan not found');
      }

      return toSubscriptionPlanResponse(row);
    });
  }
}
