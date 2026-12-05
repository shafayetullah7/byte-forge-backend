import type { TCart } from '@/_db/drizzle/schema';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { assertCartOwner } from '../../assert-cart-owner';

describe('assertCartOwner', () => {
  const guestCart: TCart = {
    id: 'cart',
    userId: null,
    guestToken: 'guest',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const transferredCart: TCart = {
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

  it('rejects missing carts', () => {
    expect(() => assertCartOwner(undefined, { userId: 'user' })).toThrow(
      CustomException,
    );
  });
});
