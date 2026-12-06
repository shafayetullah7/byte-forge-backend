import { ProductStatusEnum } from '@/_db/drizzle/enum';
import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import {
  assertSufficientStock,
  assertVariantAvailableForPurchase,
  getCartStockError,
  getInsufficientStockQuantity,
  getVariantPurchaseError,
  getVariantPurchaseIssue,
} from '../../assert-cart-variant.util';

describe('shared cart purchase and stock checks', () => {
  it('prioritizes inactive variants over unavailable products', () => {
    const variant = { isActive: false, product: null };
    expect(getVariantPurchaseIssue(variant)).toBe('variant_deactivated');
    expect(getVariantPurchaseError(variant as never)).toBe(
      'Product variant is not available',
    );
    try {
      assertVariantAvailableForPurchase(variant as never);
      throw new Error('Expected purchase rejection');
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.BAD_REQUEST,
        message: 'This product variant is not available',
        details: 'The variant has been deactivated',
      });
    }
  });

  it('rejects missing, draft and archived products', () => {
    for (const product of [
      null,
      { status: ProductStatusEnum.DRAFT },
      { status: ProductStatusEnum.ARCHIVED },
    ]) {
      const variant = { isActive: true, product };
      expect(getVariantPurchaseIssue(variant)).toBe('product_unavailable');
      expect(getVariantPurchaseError(variant as never)).toBe(
        'Product is not available for purchase',
      );
      expect(() => assertVariantAvailableForPurchase(variant as never)).toThrow(
        'This product is not available for purchase',
      );
    }
  });

  it('accepts active variants of active products', () => {
    const variant = {
      isActive: true,
      product: { status: ProductStatusEnum.ACTIVE },
    };
    expect(getVariantPurchaseIssue(variant)).toBeNull();
    expect(getVariantPurchaseError(variant as never)).toBeNull();
    expect(() =>
      assertVariantAvailableForPurchase(variant as never),
    ).not.toThrow();
  });

  it('checks available stock after reservations', () => {
    const inventory = {
      trackInventory: true,
      quantity: 10,
      reservedQuantity: 4,
    } as never;
    expect(getInsufficientStockQuantity(inventory, 6)).toBeNull();
    expect(getInsufficientStockQuantity(inventory, 7)).toBe(6);
    expect(getCartStockError(inventory, 7)).toBe(
      'Insufficient stock. Only 6 available',
    );
    expect(() => assertSufficientStock(inventory, 6)).not.toThrow();
    try {
      assertSufficientStock(inventory, 7);
      throw new Error('Expected stock rejection');
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.BAD_REQUEST,
        message: 'Insufficient stock',
        details: 'Only 6 items available. Requested: 7',
      });
    }
  });

  it('retains raw zero and negative stock values on shortage', () => {
    for (const quantity of [0, -1]) {
      const inventory = {
        trackInventory: true,
        quantity: 2,
        reservedQuantity: 2 - quantity,
      } as never;
      expect(getInsufficientStockQuantity(inventory, 1)).toBe(quantity);
      expect(getCartStockError(inventory, 1)).toBe(
        `Insufficient stock. Only ${quantity} available`,
      );
    }
  });

  it('does not impose stock limits on untracked or absent inventory', () => {
    const untracked = {
      trackInventory: false,
      quantity: 0,
      reservedQuantity: 0,
    } as never;
    for (const inventory of [untracked, null]) {
      expect(getInsufficientStockQuantity(inventory, 999)).toBeNull();
      expect(getCartStockError(inventory, 999)).toBeNull();
      expect(() => assertSufficientStock(inventory, 999)).not.toThrow();
    }
  });
});
