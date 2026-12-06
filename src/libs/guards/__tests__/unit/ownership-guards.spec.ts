import type { ExecutionContext } from '@nestjs/common';
import { EmailVerifiedGuard } from '../../email-verified-guard/email-verified.guard';
import { SellerShopGuard } from '../../seller-shop-guard/seller-shop.guard';
import { VerifiedUserAuthGuard } from '../../verified-user-auth-guard/verified-user-auth.guard';

describe('authorization guard boundaries', () => {
  function context(user?: unknown) {
    const request = { user };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { ctx, request };
  }

  it('requires authentication before email verification', () => {
    const guard = new EmailVerifiedGuard();
    expect(() => guard.canActivate(context().ctx)).toThrow(
      'Authentication required',
    );
    expect(() =>
      guard.canActivate(context({ user: { emailVerifiedAt: null } }).ctx),
    ).toThrow('Email verification required');
  });

  it('requires the authenticated seller to own the attached shop', () => {
    const guard = new SellerShopGuard();
    const user = { id: 'owner' };
    expect(() =>
      guard.canActivate(context({ user, shop: { ownerId: 'other' } }).ctx),
    ).toThrow();
    expect(() =>
      guard.canActivate(context({ shop: { ownerId: 'owner' } }).ctx),
    ).toThrow();
    expect(
      guard.canActivate(context({ user, shop: { ownerId: 'owner' } }).ctx),
    ).toBe(true);
  });

  it('does not attach an unexpected shop returned by the lookup', async () => {
    const auth = { user: { id: 'owner', emailVerifiedAt: new Date() } };
    const { ctx, request } = context(auth);
    const guard = new VerifiedUserAuthGuard(
      { canActivate: jest.fn().mockResolvedValue(true) } as never,
      new EmailVerifiedGuard(),
      {
        getShopByOwnerId: jest
          .fn()
          .mockResolvedValue({ ownerId: 'other', id: 'shop' }),
      } as never,
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({ ...auth, shop: undefined });
  });
});
