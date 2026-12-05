import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { CartContext } from '@/libs/types/cart-context.type';
import { assertCartOwner } from './assert-cart-owner';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { CartQueryService } from '../queries/cart.query';
import { CartCommandService } from './cart.command';

@Injectable()
export class ClearCartCommand {
  private readonly logger = new Logger(ClearCartCommand.name);

  constructor(
    private readonly cartQueryService: CartQueryService,
    private readonly cartCommandService: CartCommandService,
    private readonly db: DrizzleService,
  ) {}

  async execute(cartId: string, owner?: CartContext): Promise<void> {
    try {
      return await this.db.transaction(async (tx) => {
        const cart = await this.cartQueryService.getCartById(cartId, {
          tx,
          lock: true,
        });
        assertCartOwner(cart, owner);

        await this.cartCommandService.deleteAllCartItems(cartId, { tx });
      });
    } catch (error) {
      if (error instanceof CustomException) throw error;
      this.logger.error(
        `Failed to clear cart ${cartId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
