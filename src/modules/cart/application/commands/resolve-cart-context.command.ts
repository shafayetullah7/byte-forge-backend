import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { CartContext } from '@/libs/types/cart-context.type';
import { CartQueryService } from '../queries/cart.query';
import { CartCommandService } from './cart.command';
import { lockCartOwner } from './lock-cart-owner';

const isUniqueConstraintError = (error: unknown): boolean => {
  let current = error;
  for (let depth = 0; depth < 5; depth++) {
    if (typeof current !== 'object' || current === null) return false;
    const { code, cause } = current as { code?: unknown; cause?: unknown };
    if (code === '23505') return true;
    current = cause;
  }
  return false;
};

@Injectable()
export class ResolveCartContextCommand {
  constructor(
    private readonly cartQueryService: CartQueryService,
    private readonly cartCommandService: CartCommandService,
    private readonly db: DrizzleService,
  ) {}

  async execute(
    context: CartContext,
  ): Promise<{ userId?: string; guestToken?: string; cartId: string }> {
    const { userId, guestToken } = context;

    if (userId) {
      return await this.resolveUserCart(userId);
    }

    if (guestToken) {
      return await this.resolveGuestCart(guestToken);
    }

    throw new Error('No valid cart context provided');
  }

  private async resolveUserCart(
    userId: string,
  ): Promise<{ userId: string; cartId: string }> {
    return await this.db.transaction(async (tx) => {
      await lockCartOwner(tx, 'user', userId);
      const lockTx = { tx, lock: true };
      const cart = await this.cartQueryService.getCartByUserId(userId, lockTx);
      if (cart) {
        return { userId, cartId: cart.id };
      }

      try {
        const newCart = await tx.transaction((savepoint) =>
          this.cartCommandService.createCart({ userId }, { tx: savepoint }),
        );
        return { userId, cartId: newCart.id };
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        const existingCart = await this.cartQueryService.getCartByUserId(
          userId,
          lockTx,
        );
        if (existingCart) {
          return { userId, cartId: existingCart.id };
        }
        throw new Error('Failed to create or find user cart', { cause: error });
      }
    });
  }

  private async resolveGuestCart(
    guestToken: string,
  ): Promise<{ guestToken: string; cartId: string }> {
    return await this.db.transaction(async (tx) => {
      await lockCartOwner(tx, 'guest', guestToken);
      const lockTx = { tx, lock: true };
      const cart = await this.cartQueryService.getCartByGuestToken(
        guestToken,
        lockTx,
      );
      if (cart) {
        return { guestToken, cartId: cart.id };
      }

      try {
        const newCart = await tx.transaction((savepoint) =>
          this.cartCommandService.createCart({ guestToken }, { tx: savepoint }),
        );
        return { guestToken, cartId: newCart.id };
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        const existingCart = await this.cartQueryService.getCartByGuestToken(
          guestToken,
          lockTx,
        );
        if (existingCart) {
          return { guestToken, cartId: existingCart.id };
        }
        throw new Error('Failed to create or find guest cart', {
          cause: error,
        });
      }
    });
  }
}
