import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { assertCartOwner } from './assert-cart-owner';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { getCartQuantityError } from '@/libs/cart/quantity.util';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import {
  assertSufficientStock,
  getAvailableQuantity,
} from '../assert-cart-variant.util';
import { mapVariantRowToCartItemResult } from '../../mappers/cart.mapper';
import { CartRepository } from '../../repositories/cart.repository';
import { CartCommandService } from './cart.command';
import type {
  BulkUpdateCartParams,
  BulkUpdateCartResult,
} from './cart-command.types';

@Injectable()
export class BulkUpdateCartCommand {
  private readonly logger = new Logger(BulkUpdateCartCommand.name);

  constructor(
    private readonly cartRepository: CartRepository,
    private readonly cartCommandService: CartCommandService,
    private readonly db: DrizzleService,
  ) {}

  async execute(params: BulkUpdateCartParams): Promise<BulkUpdateCartResult> {
    const locale = params.locale ?? 'en';

    try {
      return await this.db.transaction(async (tx) => {
        const lockTx = { tx, lock: true };
        const cart = await this.cartRepository.getCartById(
          params.cartId,
          lockTx,
        );
        assertCartOwner(cart, params.owner);

        const updated: BulkUpdateCartResult['updated'] = [];
        const removed: BulkUpdateCartResult['removed'] = [];
        const errors: BulkUpdateCartResult['errors'] = [];

        for (const updateItem of params.items) {
          try {
            const result = await tx.transaction(async (itemTx) => {
              const itemLockTx = { tx: itemTx, lock: true };
              const cartItem = await this.cartRepository.getCartItemById(
                updateItem.itemId,
                itemLockTx,
              );

              if (!cartItem || cartItem.cartId !== params.cartId) {
                return { error: 'Cart item not found' };
              }

              const quantityError = getCartQuantityError(
                updateItem.quantity,
                true,
              );
              if (quantityError) {
                return { error: quantityError };
              }

              if (updateItem.quantity === 0) {
                await this.cartCommandService.deleteCartItem(
                  updateItem.itemId,
                  { tx: itemTx },
                );
                return {
                  removed: {
                    itemId: updateItem.itemId,
                    variantId: cartItem.variantId,
                  },
                };
              }

              const variant =
                await this.cartRepository.getVariantForCartOperation(
                  cartItem.variantId,
                  itemTx,
                );

              if (!variant) {
                return { error: 'Product variant not found' };
              }

              if (!variant.isActive) {
                return { error: 'Product variant is not available' };
              }

              if (
                !variant.product ||
                variant.product.status !== ProductStatusEnum.ACTIVE
              ) {
                return { error: 'Product is not available for purchase' };
              }

              const inventory =
                (await this.cartRepository.getInventoryByVariantIdLocked(
                  cartItem.variantId,
                  itemLockTx,
                )) ?? null;

              try {
                assertSufficientStock(inventory, updateItem.quantity);
              } catch {
                const available = getAvailableQuantity(inventory);
                return {
                  error: `Insufficient stock. Only ${available ?? 0} available`,
                };
              }

              const updatedItem = await this.cartCommandService.updateCartItem(
                updateItem.itemId,
                { quantity: updateItem.quantity },
                itemLockTx,
              );

              return {
                updated: mapVariantRowToCartItemResult(
                  updatedItem,
                  variant,
                  inventory,
                  locale,
                ),
              };
            });

            if (result.error !== undefined) {
              errors.push({ itemId: updateItem.itemId, error: result.error });
            } else if (result.removed) {
              removed.push(result.removed);
            } else if (result.updated) {
              updated.push(result.updated);
            }
          } catch {
            errors.push({
              itemId: updateItem.itemId,
              error: 'Failed to update item',
            });
          }
        }

        return { updated, removed, errors };
      });
    } catch (error) {
      if (error instanceof CustomException) throw error;
      this.logger.error(
        `Failed to bulk update cart ${params.cartId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
