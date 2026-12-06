import {
  createParamDecorator,
  ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';
import { AccessUserAuth, TAuthorizedShop } from '../types';

/**
 * Extracts the shop from req.user.shop (populated by VerifiedUserAuthGuard).
 * Throws NotFoundException if the shop is not present.
 * Must be used together with @UseGuards(VerifiedUserAuthGuard, SellerShopGuard).
 */
export const AuthenticShop = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): TAuthorizedShop => {
    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: AccessUserAuth }>();
    const auth = req.user;

    if (!auth?.user || !auth.shop || auth.shop.ownerId !== auth.user.id) {
      throw new NotFoundException('Shop not found');
    }

    return auth.shop;
  },
);
