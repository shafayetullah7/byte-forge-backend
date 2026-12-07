import { CustomException } from '@/libs/exceptions/custom.exception';
import { assertCartOwner } from '../../assert-cart-owner';

describe('assertCartOwner', () => {
  const guestCart = {
    id: 'cart',
    userId: null,
    guestToken: 'guest',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const transferredCart = {
    ...guestCart,
    userId: 'user',
    guestToken: null,
  };

  it('accepts the current guest owner', () => {
    expect(() =>
      assertCartOwner(guestCart, { guestToken: 'guest' }),
    ).not.toThrow();
  });

  it('rejects the stale guest owner after a cart transfer', () => {
    expect(() =>
      assertCartOwner(transferredCart, { guestToken: 'guest' }),
    ).toThrow(CustomException);
  });

  it('accepts only the current authenticated owner', () => {
    expect(() =>
      assertCartOwner(transferredCart, { userId: 'user' }),
    ).not.toThrow();
    expect(() => assertCartOwner(transferredCart, { userId: 'other' })).toThrow(
      CustomException,
    );
  });

  it('preserves the caller row type after validating ownership', () => {
    const cart = { userId: 'user', guestToken: null, id: 'cart' };
    assertCartOwner(cart, { userId: 'user' });
    expect(cart.id).toBe('cart');
  });

  it('rejects missing and empty ownership context', () => {
    const missingOwner = () => assertCartOwner(guestCart, undefined);
    expect(missingOwner).toThrow(CustomException);
    const emptyOwner = () => assertCartOwner(transferredCart, {});
    expect(emptyOwner).toThrow(CustomException);
  });

  it('rejects missing carts', () => {
    expect(() => assertCartOwner(undefined, { userId: 'user' })).toThrow(
      CustomException,
    );
  });
});
