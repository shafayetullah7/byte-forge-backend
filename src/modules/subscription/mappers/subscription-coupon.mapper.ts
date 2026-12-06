import { SubscriptionDurationUnitEnum } from '@/_db/drizzle/enum/subscription-duration-unit.enum';

export type SubscriptionCouponResponse = {
  id: string;
  code: string;
  durationValue: number;
  durationUnit: string;
  maxRedemptions: number | null;
  redemptionCount: number;
  redemptionsRemaining: number | null;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export function toSubscriptionCouponResponse(
  row: Omit<
    SubscriptionCouponResponse,
    | 'redemptionsRemaining'
    | 'validFrom'
    | 'validUntil'
    | 'createdAt'
    | 'updatedAt'
  > & {
    validFrom: Date | null;
    validUntil: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
): SubscriptionCouponResponse {
  const redemptionsRemaining =
    row.maxRedemptions === null
      ? null
      : Math.max(0, row.maxRedemptions - row.redemptionCount);

  return {
    id: row.id,
    code: row.code,
    durationValue: row.durationValue,
    durationUnit: row.durationUnit,
    maxRedemptions: row.maxRedemptions,
    redemptionCount: row.redemptionCount,
    redemptionsRemaining,
    validFrom: row.validFrom?.toISOString() ?? null,
    validUntil: row.validUntil?.toISOString() ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const SUBSCRIPTION_COUPON_DURATION_UNITS = Object.values(
  SubscriptionDurationUnitEnum,
);
