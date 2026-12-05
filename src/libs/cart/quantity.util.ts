/** Maximum quantity of one variant accepted by the cart mutation API. */
export const MAX_CART_ITEM_QUANTITY = 999;

export function getCartQuantityError(
  quantity: number,
  allowZero = false,
): string | undefined {
  if (!Number.isInteger(quantity)) {
    return 'Quantity must be a whole number';
  }
  const minimum = allowZero ? 0 : 1;
  if (quantity < minimum) {
    return `Quantity must be at least ${minimum}`;
  }
  if (quantity > MAX_CART_ITEM_QUANTITY) {
    return `Quantity cannot exceed ${MAX_CART_ITEM_QUANTITY}`;
  }
  return undefined;
}
