import { Injectable } from '@nestjs/common';
import type { CartContext } from '@/libs/types/cart-context.type';
import { CartQueryService } from './cart.query';
import type { CartCountResult } from './get-cart.query.types';

@Injectable()
export class GetCartCountQuery {
  constructor(private readonly cartQueryService: CartQueryService) {}

  async execute(context: CartContext): Promise<CartCountResult> {
    if (context.userId) {
      return this.cartQueryService.getCountForOwner({ userId: context.userId });
    }
    if (context.guestToken) {
      return this.cartQueryService.getCountForOwner({
        guestToken: context.guestToken,
      });
    }
    return { itemsCount: 0, totalQuantity: 0 };
  }
}
