import { normalizeCouponCode } from '../../normalize-coupon-code';

describe('normalizeCouponCode', () => {
  it.each([
    [' welcome ', 'WELCOME'],
    ['\tWinter-25\n', 'WINTER-25'],
    ['a b', 'A B'],
    ['', ''],
  ])('preserves normalization semantics for %j', (input, expected) => {
    const normalized = normalizeCouponCode(input);
    expect(normalized).toBe(expected);
    expect(normalizeCouponCode(normalized)).toBe(expected);
  });
});
