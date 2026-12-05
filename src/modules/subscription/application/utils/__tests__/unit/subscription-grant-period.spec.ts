import {
  calculateGrantPeriod,
  SubscriptionAlreadyActiveError,
  SubscriptionDurationUnit,
  assertCanRedeemCoupon,
} from '../../../../domain';

describe('shared subscription grant period', () => {
  const now = new Date('2026-01-31T12:30:00Z');

  it('starts a new grant at the current time when the old period expired', () => {
    const grant = calculateGrantPeriod(
      new Date('2025-12-31T00:00:00Z'),
      1,
      SubscriptionDurationUnit.MONTH,
      now,
    );
    expect(grant).toEqual({
      periodStart: now,
      periodEnd: new Date('2026-02-28T12:30:00Z'),
      status: 'ACTIVE',
    });
  });

  it('extends an existing grant without consuming its remaining period', () => {
    const previous = new Date('2026-02-15T10:00:00Z');
    const grant = calculateGrantPeriod(
      previous,
      10,
      SubscriptionDurationUnit.DAY,
      now,
    );
    expect(grant.periodStart).toEqual(previous);
    expect(grant.periodEnd).toEqual(new Date('2026-02-25T10:00:00Z'));
  });

  it('reports a typed active-subscription conflict', () => {
    expect(() =>
      assertCanRedeemCoupon(new Date('2026-02-01T00:00:00Z'), now),
    ).toThrow(SubscriptionAlreadyActiveError);
  });
});
