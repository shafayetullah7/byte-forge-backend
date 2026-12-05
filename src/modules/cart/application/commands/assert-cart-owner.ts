import type { TCart } from '@/_db/drizzle/schema';
import { CustomException } from '@/libs/exceptions/custom.exception';
import type { CartContext } from '@/libs/types/cart-context.type';

/** Recheck ownership after locking the cart, including after guest migration. */
export function assertCartOwner(
  cart: TCart | undefined,
  owner?: CartContext,
): asserts cart is TCart {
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
