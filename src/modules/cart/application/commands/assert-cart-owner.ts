import { CustomException } from '@/libs/exceptions/custom.exception';
import type { CartContext } from '@/libs/types/cart-context.type';

type CartOwnership = { userId: string | null; guestToken: string | null };

/** Recheck ownership after locking the cart, including after guest migration. */
export function assertCartOwner<T extends CartOwnership>(
  cart: T | undefined,
  owner?: CartContext,
): asserts cart is T {
  const matches = owner?.userId
    ? cart?.userId === owner.userId
    : owner?.guestToken
      ? cart?.userId === null && cart.guestToken === owner.guestToken
      : owner === undefined;
  if (!cart || !matches) {
    throw CustomException.notFound({
      message: 'Cart not found',
      details: 'No cart exists',
    });
  }
}
