import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  toSubscriptionPlanResponse,
  type SubscriptionPlanResponse,
} from '../../mappers/subscription-plan.mapper';
import { SubscriptionPlanRepository } from '../../repositories/subscription-plan.repository';
import type { UpdateSubscriptionPlanDto } from '../../controllers/dto/update-subscription-plan.dto';

import type { SubscriptionPlanUpdateInput } from '../../repositories/subscription-plan.repository.types';

@Injectable()
export class UpdateSubscriptionPlanCommand {
  constructor(
    private readonly subscriptionPlanRepository: SubscriptionPlanRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(
    id: string,
    dto: UpdateSubscriptionPlanDto,
  ): Promise<SubscriptionPlanResponse> {
    return this.db.transaction(async (tx) => {
      const existing = await this.subscriptionPlanRepository.findById(
        id,
        tx,
        'update',
      );
      if (!existing) {
        throw new NotFoundException('Subscription plan not found');
      }

      if (existing.isRetired && dto.isActiveForNew === true) {
        throw new BadRequestException('Retired plans cannot be reactivated');
      }

      const patch: SubscriptionPlanUpdateInput = {};
      if (dto.name !== undefined) patch.name = dto.name;
      if (dto.description !== undefined) patch.description = dto.description;
      if (dto.interval !== undefined) patch.interval = dto.interval;
      if (dto.priceBdt !== undefined) patch.priceBdt = dto.priceBdt;
      if (dto.isActiveForNew !== undefined) {
        patch.isActiveForNew = dto.isActiveForNew;
      }
      if (dto.sortOrder !== undefined) patch.sortOrder = dto.sortOrder;

      if (Object.keys(patch).length === 0) {
        throw new BadRequestException('At least one field must be provided');
      }
      const row = await this.subscriptionPlanRepository.update(id, patch, tx);

      if (!row) {
        throw new NotFoundException('Subscription plan not found');
      }

      return toSubscriptionPlanResponse(row);
    });
  }
}
