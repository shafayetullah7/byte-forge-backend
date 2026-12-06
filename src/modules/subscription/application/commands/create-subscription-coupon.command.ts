import { normalizeCouponCode } from '../../domain/normalize-coupon-code';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { validateCouponConfiguration } from '../utils/validate-coupon-configuration';
import type { CreateSubscriptionCouponDto } from '../../controllers/dto/create-subscription-coupon.dto';
import {
  toSubscriptionCouponResponse,
  type SubscriptionCouponResponse,
} from '../../mappers/subscription-coupon.mapper';
import { SubscriptionCouponRepository } from '../../repositories/subscription-coupon.repository';

@Injectable()
export class CreateSubscriptionCouponCommand {
  constructor(
    private readonly subscriptionCouponRepository: SubscriptionCouponRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(
    dto: CreateSubscriptionCouponDto,
  ): Promise<SubscriptionCouponResponse> {
    return this.db.transaction(async (tx) => {
      await this.subscriptionCouponRepository.lockCatalog(tx);
      const normalizedCode = normalizeCouponCode(dto.code);
      const existing = await this.subscriptionCouponRepository.findByCode(
        normalizedCode,
        tx,
      );

      if (existing) {
        throw new BadRequestException(
          `Subscription coupon with code '${normalizedCode}' already exists`,
        );
      }

      const values = {
        code: normalizedCode,
        durationValue: dto.durationValue,
        durationUnit: dto.durationUnit,
        maxRedemptions: dto.maxRedemptions ?? null,
        validFrom: dto.validFrom ? new Date(dto.validFrom) : null,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        isActive: true,
      };
      validateCouponConfiguration({ ...values, redemptionCount: 0 });
      const row = await this.subscriptionCouponRepository.create(values, tx);

      return toSubscriptionCouponResponse(row);
    });
  }
}
