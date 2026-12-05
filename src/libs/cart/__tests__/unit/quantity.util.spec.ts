import {
  getCartQuantityError,
  MAX_CART_ITEM_QUANTITY,
} from '../../quantity.util';

describe('getCartQuantityError', () => {
  it.each([1, 500, MAX_CART_ITEM_QUANTITY])(
    'accepts quantity %i within the limit',
    (quantity) => {
      expect(getCartQuantityError(quantity)).toBeUndefined();
    },
  );

  it.each([-1, 0, 1.5, NaN, Infinity, MAX_CART_ITEM_QUANTITY + 1])(
    'rejects invalid quantity %s',
    (quantity) => {
      expect(getCartQuantityError(quantity)).toBeDefined();
    },
  );

  it('allows zero only for a bulk removal', () => {
    expect(getCartQuantityError(0, true)).toBeUndefined();
    expect(getCartQuantityError(0)).toBeDefined();
  });

  it('rejects combined quantities beyond the per-variant limit', () => {
    expect(getCartQuantityError(600 + 400)).toBe('Quantity cannot exceed 999');
  });
});
