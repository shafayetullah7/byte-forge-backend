import { Injectable, Logger } from '@nestjs/common';
import type { CartContext } from '@/libs/types/cart-context.type';
import { assertCartOwner } from '../commands/assert-cart-owner';
import { mapCartWithItemsToResult } from '../../mappers/cart.mapper';
import { CartQueryService } from './cart.query';
import type { CartResult } from './get-cart.query.types';

@Injectable()
export class GetCartQuery {
  private readonly logger = new Logger(GetCartQuery.name);

  constructor(private readonly cartQueryService: CartQueryService) {}

  async execute(
    cartId: string,
    locale: string = 'en',
    owner?: CartContext,
  ): Promise<CartResult | null> {
    try {
      const cart = await this.cartQueryService.getCartWithItemsById(cartId);

      if (!cart) {
        return null;
      }

      assertCartOwner(cart, owner);
      const variantIds = cart.items.map((item) => item.variantId);
      const inventories =
        await this.cartQueryService.getInventoryByVariantIds(variantIds);

      return mapCartWithItemsToResult(cart, locale, inventories);
    } catch (error) {
      this.logger.error(
        `Failed to get cart ${cartId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
