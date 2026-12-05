import { isShippingCost } from '../../shipping-rate-validation';

describe('shipping cost validation', () => {
  it.each(['0', '0.01', '12.3', '999999.99'])('accepts %s', (value) => {
    expect(isShippingCost(value)).toBe(true);
  });

  it.each(['12abc', '1.001', '-1', '1000000', 'NaN', ''])(
    'rejects %s',
    (value) => {
      expect(isShippingCost(value)).toBe(false);
    },
  );
});
