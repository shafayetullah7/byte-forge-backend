import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { assertCartOwner } from './assert-cart-owner';
import { getCartQuantityError } from '@/libs/cart/quantity.util';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import { getAvailableQuantity } from '../assert-cart-variant.util';
import { mapCartWithItemsToResult } from '../../mappers/cart.mapper';
import { CartRepository } from '../../repositories/cart.repository';
import { CartCommandService } from './cart.command';
import type { MergeCartParams, MergeCartResult } from './cart-command.types';

@Injectable()
export class MergeCartCommand {
  private readonly logger = new Logger(MergeCartCommand.name);

  constructor(
    private readonly cartRepository: CartRepository,
    private readonly cartCommandService: CartCommandService,
    private readonly db: DrizzleService,
  ) {}

  async execute(params: MergeCartParams): Promise<MergeCartResult> {
    const locale = params.locale ?? 'en';

    try {
      return await this.db.transaction(async (tx) => {
        const lockTx = { tx, lock: true };
        const cart = await this.cartRepository.getCartById(
          params.cartId,
          lockTx,
        );
        assertCartOwner(cart, params.owner);

        const failedItems: MergeCartResult['failedItems'] = [];

        for (const guestItem of params.guestItems) {
          try {
            const reason = await tx.transaction(async (itemTx) => {
              const itemLockTx = { tx: itemTx, lock: true };
              const quantityError = getCartQuantityError(guestItem.quantity);
              if (quantityError) return quantityError;
              const variant =
                await this.cartRepository.getVariantForCartOperation(
                  guestItem.variantId,
                  itemTx,
                );

              if (!variant) {
                return 'Product variant not found';
              }

              if (!variant.isActive) {
                return 'Product variant is not available';
              }

              if (
                !variant.product ||
                variant.product.status !== ProductStatusEnum.ACTIVE
              ) {
                return 'Product is not available for purchase';
              }

              const inventory =
                (await this.cartRepository.getInventoryByVariantIdLocked(
                  guestItem.variantId,
                  itemLockTx,
                )) ?? null;

              const existingItem = await this.cartRepository.getCartItem(
                cart.id,
                guestItem.variantId,
                itemLockTx,
              );

              const newQuantity =
                (existingItem?.quantity ?? 0) + guestItem.quantity;
              const totalQuantityError = getCartQuantityError(newQuantity);
              if (totalQuantityError) return totalQuantityError;

              const availableQuantity = getAvailableQuantity(inventory);
              if (
                availableQuantity !== null &&
                availableQuantity < newQuantity
              ) {
                return `Insufficient stock. Only ${availableQuantity} available`;
              }

              if (existingItem) {
                await this.cartCommandService.updateCartItem(
                  existingItem.id,
                  { quantity: newQuantity },
                  itemLockTx,
                );
              } else {
                await this.cartCommandService.createCartItem(
                  {
                    cartId: cart.id,
                    variantId: guestItem.variantId,
                    quantity: guestItem.quantity,
                  },
                  { tx: itemTx },
                );
              }
              return undefined;
            });
            if (reason !== undefined) {
              failedItems.push({ variantId: guestItem.variantId, reason });
            }
          } catch {
            failedItems.push({
              variantId: guestItem.variantId,
              reason: 'Failed to merge item',
            });
          }
        }

        const updatedCart = await this.cartRepository.getCartWithItemsById(
          params.cartId,
          tx,
        );
        if (!updatedCart) {
          throw new Error('Failed to retrieve cart after merge');
        }

        const variantIds = updatedCart.items.map((item) => item.variantId);
        const inventories = await this.cartRepository.getInventoryByVariantIds(
          variantIds,
          tx,
        );

        return {
          mergedCount: params.guestItems.length - failedItems.length,
          failedItems,
          cart: mapCartWithItemsToResult(updatedCart, locale, inventories),
        };
      });
    } catch (error) {
      this.logger.error(
        `Failed to merge cart ${params.cartId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
