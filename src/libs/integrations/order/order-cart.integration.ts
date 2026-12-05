import { Injectable } from '@nestjs/common';
import type { DrizzleTx, TLockTransaction } from '@/libs/db/types';
import {
  CartCommandService,
  CartQueryService,
} from '@/modules/cart/application';

@Injectable()
export class OrderCartIntegration {
  constructor(
    private readonly cartQueryService: CartQueryService,
    private readonly cartCommandService: CartCommandService,
  ) {}

  getCartById(cartId: string, transaction?: TLockTransaction) {
    return this.cartQueryService.getCartById(cartId, transaction);
  }

  getCartWithItemsAndShopById(cartId: string, tx?: DrizzleTx) {
    return this.cartQueryService.getCartWithItemsAndShopById(cartId, tx);
  }

  getInventoryByVariantIds(variantIds: string[], tx?: DrizzleTx) {
    return this.cartQueryService.getInventoryByVariantIds(variantIds, tx);
  }

  removeOrderedItems(itemIds: string[], transaction: TLockTransaction) {
    return this.cartCommandService.removeOrderedItems(itemIds, transaction);
  }

  getCartByUserId(userId: string) {
    return this.cartQueryService.getCartByUserId(userId);
  }

  getCartByGuestToken(guestToken: string) {
    return this.cartQueryService.getCartByGuestToken(guestToken);
  }
}
