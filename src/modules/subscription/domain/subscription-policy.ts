import { SubscriptionDurationUnit } from './subscription-duration';
import {
  SubscriptionAlreadyActiveError,
  SubscriptionDomainError,
} from './subscription.errors';
import { SubscriptionStatus } from './subscription-status';

export function computeStatus(
  periodEnd: Date | null | undefined,
  now: Date = new Date(),
): SubscriptionStatus {
  if (!periodEnd) {
    return SubscriptionStatus.NONE;
  }
  return now.getTime() < periodEnd.getTime()
    ? SubscriptionStatus.ACTIVE
    : SubscriptionStatus.EXPIRED;
}

export function isEntitlementActive(
  periodEnd: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return computeStatus(periodEnd, now) === SubscriptionStatus.ACTIVE;
}

/**
 * Extends subscription from the later of `currentPeriodEnd` or `now`.
 * Uses calendar months/days (not fixed 30-day months).
 */
export function extendPeriod(
  currentPeriodEnd: Date | null | undefined,
  durationValue: number,
  unit: SubscriptionDurationUnit,
  now: Date = new Date(),
): Date {
  if (!Number.isSafeInteger(durationValue) || durationValue <= 0) {
    throw new SubscriptionDomainError('Duration must be a positive integer');
  }

  const baseMs = Math.max(
    currentPeriodEnd?.getTime() ?? Number.NEGATIVE_INFINITY,
    now.getTime(),
  );
  const base = new Date(baseMs);

  let end: Date;
  if (unit === SubscriptionDurationUnit.DAY) {
    end = addCalendarDays(base, durationValue);
  } else if (unit === SubscriptionDurationUnit.MONTH) {
    end = addCalendarMonths(base, durationValue);
  } else {
    throw new SubscriptionDomainError(
      `Unsupported duration unit: ${String(unit)}`,
    );
  }
  if (!Number.isFinite(end.getTime()) || end.getTime() <= baseMs) {
    throw new SubscriptionDomainError('Subscription period is out of range');
  }
  return end;
}

/** Calculate the grant and its invoice period from the same starting point. */
export function calculateGrantPeriod(
  currentPeriodEnd: Date | null | undefined,
  durationValue: number,
  unit: SubscriptionDurationUnit,
  now: Date,
) {
  const periodStart = new Date(
    Math.max(currentPeriodEnd?.getTime() ?? now.getTime(), now.getTime()),
  );
  const periodEnd = extendPeriod(currentPeriodEnd, durationValue, unit, now);
  return { periodStart, periodEnd, status: computeStatus(periodEnd, now) };
}

/** Rejects coupon redeem while an active paid period is still in effect. */
export function assertCanRedeemCoupon(
  currentPeriodEnd: Date | null | undefined,
  now: Date = new Date(),
): void {
  if (currentPeriodEnd && isEntitlementActive(currentPeriodEnd, now)) {
    throw new SubscriptionAlreadyActiveError(currentPeriodEnd);
  }
}

export type CouponRedeemDefinition = {
  isActive: boolean;
  validFrom: Date | null;
  validUntil: Date | null;
  maxRedemptions: number | null;
  redemptionCount: number;
};

/** Validates coupon row state before incrementing redemption count. */
export function assertCouponDefinitionValid(
  coupon: CouponRedeemDefinition,
  now: Date = new Date(),
): void {
  if (!coupon.isActive) {
    throw new SubscriptionDomainError('Coupon is not active');
  }

  if (coupon.validFrom && now.getTime() < coupon.validFrom.getTime()) {
    throw new SubscriptionDomainError('Coupon is not yet valid');
  }

  if (coupon.validUntil && now.getTime() >= coupon.validUntil.getTime()) {
    throw new SubscriptionDomainError('Coupon has expired');
  }

  if (
    coupon.maxRedemptions !== null &&
    coupon.redemptionCount >= coupon.maxRedemptions
  ) {
    throw new SubscriptionDomainError('Coupon redemption limit reached');
  }
}

function addCalendarDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Calendar months with end-of-month clamping (e.g. Jan 31 + 1 → Feb 28/29). */
function addCalendarMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0),
  ).getUTCDate();

  return new Date(
    Date.UTC(
      targetYear,
      normalizedMonth,
      Math.min(day, lastDayOfTargetMonth),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}
