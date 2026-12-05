import { subscriptionPlanPriceSchema } from '../../subscription-plan-price.schema';

describe('subscription plan price validation', () => {
  it.each([
    ['0', '0.00'],
    ['499.9', '499.90'],
    [499.99, '499.99'],
    ['9999999999.99', '9999999999.99'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(subscriptionPlanPriceSchema.parse(input)).toBe(expected);
  });

  it.each(['10000000000', '1.001', 1.001, '-1', '12abc', ''])(
    'rejects invalid price %s',
    (input) => {
      expect(subscriptionPlanPriceSchema.safeParse(input).success).toBe(false);
    },
  );
});
