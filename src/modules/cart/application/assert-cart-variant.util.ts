import { getCartQuantityError } from '@/libs/cart/quantity.util';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import type { InventoryStockSnapshot } from '@/libs/cart/stock.util';
import { CustomException } from '@/libs/exceptions/custom.exception';
import type { CartVariantForOperation } from '../repositories/cart.repository.types';

type CartStock = Pick<
  InventoryStockSnapshot,
  'quantity' | 'reservedQuantity' | 'trackInventory'
> | null;

export function assertVariantExists(
  variant: CartVariantForOperation | null | undefined,
  variantId?: string,
): asserts variant is CartVariantForOperation {
  if (!variant) {
    throw CustomException.notFound({
      message: 'Product variant not found',
      details: variantId ? `Variant ID: ${variantId}` : undefined,
    });
  }
}

/** Keep purchase eligibility independent of the caller's error format. */
export function getVariantPurchaseIssue(variant: {
  isActive: boolean;
  product?: { status: string } | null;
}): 'variant_deactivated' | 'product_unavailable' | null {
  if (!variant.isActive) return 'variant_deactivated';
  if (!variant.product || variant.product.status !== ProductStatusEnum.ACTIVE) {
    return 'product_unavailable';
  }
  return null;
}

export function getVariantPurchaseError(
  variant: CartVariantForOperation,
): string | null {
  const issue = getVariantPurchaseIssue(variant);
  if (issue === 'variant_deactivated') {
    return 'Product variant is not available';
  }
  if (issue === 'product_unavailable') {
    return 'Product is not available for purchase';
  }
  return null;
}

export function assertVariantAvailableForPurchase(
  variant: CartVariantForOperation,
): void {
  const issue = getVariantPurchaseIssue(variant);
  if (issue === 'variant_deactivated') {
    throw CustomException.badRequest({
      message: 'This product variant is not available',
      details: 'The variant has been deactivated',
    });
  }

  if (issue === 'product_unavailable') {
    throw CustomException.badRequest({
      message: 'This product is not available for purchase',
      details: `Product status: ${variant.product?.status ?? 'not found'}`,
    });
  }
}

export function assertCartQuantity(quantity: number): void {
  const message = getCartQuantityError(quantity);
  if (message) {
    throw CustomException.badRequest({ message });
  }
}

export function assertSufficientStock(
  inventory: CartStock,
  quantity: number,
  options?: { message?: string; details?: string },
): void {
  const availableQuantity = getInsufficientStockQuantity(inventory, quantity);
  if (availableQuantity !== null) {
    throw CustomException.badRequest({
      message: options?.message ?? 'Insufficient stock',
      details:
        options?.details ??
        `Only ${availableQuantity} items available. Requested: ${quantity}`,
    });
  }
}

export function getAvailableQuantity(inventory: CartStock): number | null {
  if (!inventory?.trackInventory) {
    return null;
  }
  return inventory.quantity - inventory.reservedQuantity;
}

/** Return the actual available stock on shortage, including zero or negatives. */
export function getInsufficientStockQuantity(
  inventory: CartStock,
  quantity: number,
): number | null {
  const available = getAvailableQuantity(inventory);
  return available !== null && available < quantity ? available : null;
}

export function getCartStockError(
  inventory: CartStock,
  quantity: number,
): string | null {
  const available = getInsufficientStockQuantity(inventory, quantity);
  return available === null
    ? null
    : `Insufficient stock. Only ${available} available`;
}
