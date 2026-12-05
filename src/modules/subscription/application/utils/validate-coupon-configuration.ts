import { BadRequestException } from '@nestjs/common';
import {
  extendPeriod,
  SubscriptionDomainError,
  SubscriptionDurationUnit,
} from '../../domain';

type CouponConfiguration = {
  code: string;
  durationValue: number;
  durationUnit: SubscriptionDurationUnit;
  maxRedemptions: number | null;
  redemptionCount: number;
  validFrom: Date | null;
  validUntil: Date | null;
};

export function validateCouponConfiguration(
  coupon: CouponConfiguration,
): void {
  if (!coupon.code.trim() || coupon.code.length > 64) {
    throw new BadRequestException('Invalid coupon code');
  }
  if (
    coupon.maxRedemptions !== null &&
    (!Number.isInteger(coupon.maxRedemptions) ||
      coupon.maxRedemptions <= 0 ||
      coupon.maxRedemptions > 2147483647 ||
      coupon.maxRedemptions < coupon.redemptionCount)
  ) {
    throw new BadRequestException('Invalid coupon redemption limit');
  }
  if (
    (coupon.validFrom && !Number.isFinite(coupon.validFrom.getTime())) ||
    (coupon.validUntil && !Number.isFinite(coupon.validUntil.getTime())) ||
    (coupon.validFrom &&
      coupon.validUntil &&
      coupon.validFrom >= coupon.validUntil)
  ) {
    throw new BadRequestException('Invalid coupon validity range');
  }
  try {
    extendPeriod(
      null,
      coupon.durationValue,
      coupon.durationUnit,
      coupon.validFrom ?? new Date(),
    );
  } catch (error) {
    if (error instanceof SubscriptionDomainError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}
