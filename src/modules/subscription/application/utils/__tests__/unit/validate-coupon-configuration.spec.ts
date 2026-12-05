import { SubscriptionDurationUnit } from '../../../../domain';
import { validateCouponConfiguration } from '../../validate-coupon-configuration';

describe('coupon configuration', () => {
  const coupon = {
    code: 'WELCOME',
    durationValue: 30,
    durationUnit: SubscriptionDurationUnit.DAY,
    redemptionCount: 5,
    maxRedemptions: 10,
    validFrom: new Date('2026-06-01T00:00:00Z'),
    validUntil: new Date('2026-07-01T00:00:00Z'),
  };

  it('accepts a valid coupon', () => {
    expect(() => validateCouponConfiguration(coupon)).not.toThrow();
  });

  it('rejects a reversed or empty validity range', () => {
    expect(() =>
      validateCouponConfiguration({ ...coupon, validUntil: coupon.validFrom }),
    ).toThrow('Invalid coupon validity range');
  });

  it('rejects reducing the cap below existing redemptions', () => {
    expect(() =>
      validateCouponConfiguration({ ...coupon, maxRedemptions: 4 }),
    ).toThrow('Invalid coupon redemption limit');
  });

  it('allows a cap equal to existing redemptions', () => {
    expect(() =>
      validateCouponConfiguration({ ...coupon, maxRedemptions: 5 }),
    ).not.toThrow();
  });
});
