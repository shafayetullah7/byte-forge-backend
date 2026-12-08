import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HeaderResolver, I18nModule } from 'nestjs-i18n';
import { join } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import cookieParser = require('cookie-parser');
import { JwtResourceGuard } from '@/libs/auth/jwt-resource.guard';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { CookieService } from '@/libs/modules/cookie/cookie.service';
import { GuestTokenMiddleware } from '@/libs/middleware/guest-token.middleware';
import { CartAccessGuard } from '@/libs/guards/cart-access-guard/cart-access.guard';
import { UserAuthGuard } from '@/libs/guards/user-auth-guard/user-auth.guard';
import { OidcIdentityProvisionerService } from '@/modules/auth/application/oidc-identity-provisioner.service';
import { ResponseService } from '@/libs/modules/response/response.service';
import { createNativeSchemaPipe } from '@/libs/schemas/native-schema.pipe';
import { CartController } from '@/modules/cart/controllers/cart.controller';
import { CartFacade } from '@/modules/cart/application/cart.facade';
import { BuyerCheckoutController } from '@/modules/order/controllers/buyer-checkout.controller';
import { OrderCartIntegration } from '@/libs/integrations/order';
import { PlaceOrderCommand } from '@/modules/order/application/commands';
import { CalculatePriceBreakdownQuery } from '@/modules/order/application/queries/calculate-price-breakdown.query';
import { WishlistController } from '@/modules/cart/controllers/wishlist.controller';
import { AddWishlistItemCommand } from '@/modules/cart/application/commands/add-wishlist-item.command';
import { RemoveWishlistItemCommand } from '@/modules/cart/application/commands/remove-wishlist-item.command';
import { ListWishlistQuery } from '@/modules/cart/application/queries/list-wishlist.query';
import { BuyerReviewsController } from '@/modules/review/controllers/buyer-reviews.controller';
import { CreateBuyerReviewCommand } from '@/modules/review/application/commands';
import {
  GetBuyerReviewEligibilityQuery,
  ListBuyerReviewsQuery,
} from '@/modules/review/application/queries';

describe('Commerce HTTP authorization (isolated)', () => {
  let app: INestApplication<App>;
  const root = '/api/v1/user/buyer';
  const origin = 'https://storefront.example.test';
  const guestA = '11111111-1111-4111-8111-111111111111';
  const guestB = '22222222-2222-4222-8222-222222222222';
  const resourceId = '33333333-3333-4333-8333-333333333333';
  const csrf = '44444444-4444-4444-8444-444444444444';
  const cookie = (guest: string) =>
    'guestToken=' + guest + '; bf-xsrf-token=' + csrf;
  const cart = {
    getCartCount: jest.fn().mockResolvedValue({ count: 0 }),
    bulkUpdateCartItems: jest.fn().mockResolvedValue({}),
    bulkRemoveCartItems: jest.fn().mockResolvedValue({}),
    updateCartItem: jest.fn(),
    removeCartItem: jest.fn(),
  };
  const cartIntegration = {
    getCartByUserId: jest.fn().mockResolvedValue({ id: 'owned-cart' }),
    getCartByGuestToken: jest.fn(),
    getCartWithItemsAndShopById: jest
      .fn()
      .mockResolvedValue({ userId: 'buyer-b', items: [] }),
  };
  const getAddressById = jest.fn().mockResolvedValue({ userId: 'buyer-a' });
  const place = jest.fn();
  const removeItem = jest.fn().mockResolvedValue([]);
  const createVerifiedPurchaseReview = jest
    .fn()
    .mockResolvedValue({ kind: 'NOT_FOUND' });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        I18nModule.forRoot({
          fallbackLanguage: 'en',
          loaderOptions: { path: join(__dirname, '../src/i18n/') },
          resolvers: [new HeaderResolver(['x-locale'])],
        }),
      ],
      controllers: [
        CartController,
        BuyerCheckoutController,
        WishlistController,
        BuyerReviewsController,
      ],
      providers: [
        JwtResourceGuard,
        CartAccessGuard,
        UserAuthGuard,
        ResponseService,
        CookieService,
        GuestTokenMiddleware,
        {
          provide: OidcJwksClientService,
          useValue: {
            verifyAccessToken: (token: string) =>
              Promise.resolve({ payload: { sub: token } }),
          },
        },
        {
          provide: AppConfigService,
          useValue: {
            nodeEnv: 'test',
            allowedOrigins: [origin],
            oidcIssuer: 'https://identity.example.test',
            oidcDefaultResource: 'https://api.example.test',
          },
        },
        {
          provide: OidcIdentityProvisionerService,
          useValue: {
            resolveFromToken: ({ sub }: { sub: string }) =>
              Promise.resolve({ id: sub, emailVerifiedAt: new Date(0) }),
          },
        },
        { provide: CartFacade, useValue: cart },
        { provide: OrderCartIntegration, useValue: cartIntegration },
        { provide: PlaceOrderCommand, useValue: { execute: place } },
        {
          provide: CalculatePriceBreakdownQuery,
          useValue: new CalculatePriceBreakdownQuery(
            cartIntegration as never,
            { getAddressById } as never,
            {} as never,
          ),
        },
        { provide: AddWishlistItemCommand, useValue: { execute: jest.fn() } },
        { provide: ListWishlistQuery, useValue: { execute: jest.fn() } },
        {
          provide: RemoveWishlistItemCommand,
          useValue: new RemoveWishlistItemCommand({ removeItem } as never),
        },
        { provide: ListBuyerReviewsQuery, useValue: { execute: jest.fn() } },
        {
          provide: GetBuyerReviewEligibilityQuery,
          useValue: { execute: jest.fn() },
        },
        {
          provide: CreateBuyerReviewCommand,
          useValue: new CreateBuyerReviewCommand({
            createVerifiedPurchaseReview,
          } as never),
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    const middleware = app.get(GuestTokenMiddleware);
    app.use(middleware.use.bind(middleware));
    app.useGlobalPipes(createNativeSchemaPipe());
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each([guestA, guestB])('uses only the guest cookie %s', async (guest) => {
    await request(app.getHttpServer())
      .get(root + '/cart/count?guestToken=foreign&userId=foreign')
      .set('Cookie', cookie(guest))
      .expect(200);
    expect(cart.getCartCount).toHaveBeenCalledWith({
      userId: undefined,
      guestToken: guest,
      pendingMerge: false,
    });
  });

  it('derives signed-in cart context from verified identity', async () => {
    await request(app.getHttpServer())
      .get(root + '/cart/count?userId=buyer-a')
      .set('Authorization', 'Bearer buyer-b')
      .set('Cookie', cookie(guestA))
      .expect(200);
    expect(cart.getCartCount).toHaveBeenCalledWith({
      userId: 'buyer-b',
      guestToken: guestA,
      pendingMerge: true,
    });
  });

  it('rejects guest cart writes without the CSRF token', async () => {
    await request(app.getHttpServer())
      .patch(root + '/cart/items/bulk')
      .set('Cookie', cookie(guestA))
      .send({ items: [{ itemId: resourceId, quantity: 1 }] })
      .expect(403);
    expect(cart.bulkUpdateCartItems).not.toHaveBeenCalled();
  });

  it('dispatches bulk update to the static route', async () => {
    const body = { items: [{ itemId: resourceId, quantity: 1 }] };
    await request(app.getHttpServer())
      .patch(root + '/cart/items/bulk')
      .set('Cookie', cookie(guestA))
      .set('x-xsrf-token', csrf)
      .set('Origin', origin)
      .send(body)
      .expect(200);
    expect(cart.bulkUpdateCartItems).toHaveBeenCalledWith(
      { userId: undefined, guestToken: guestA, pendingMerge: false },
      body,
      'en',
    );
    expect(cart.updateCartItem).not.toHaveBeenCalled();
  });

  it('dispatches bulk removal to the static route', async () => {
    const body = { itemIds: [resourceId] };
    await request(app.getHttpServer())
      .delete(root + '/cart/items/bulk')
      .set('Cookie', cookie(guestB))
      .set('x-xsrf-token', csrf)
      .set('Origin', origin)
      .send(body)
      .expect(200);
    expect(cart.bulkRemoveCartItems).toHaveBeenCalledWith(
      { userId: undefined, guestToken: guestB, pendingMerge: false },
      body,
    );
    expect(cart.removeCartItem).not.toHaveBeenCalled();
  });

  it.each(['price-breakdown', 'place-order'])(
    'rejects guest checkout at %s before accessing cart data',
    async (route) => {
      await request(app.getHttpServer())
        .post(root + '/checkout/' + route)
        .set('Cookie', cookie(guestA))
        .set('x-xsrf-token', csrf)
        .set('Origin', origin)
        .send({ addressId: resourceId, itemIds: [resourceId] })
        .expect(400);
      expect(cartIntegration.getCartByGuestToken).not.toHaveBeenCalled();
      expect(cartIntegration.getCartByUserId).not.toHaveBeenCalled();
      expect(place).not.toHaveBeenCalled();
    },
  );

  it('rejects a foreign address during an authenticated price preview', async () => {
    await request(app.getHttpServer())
      .post(root + '/checkout/price-breakdown')
      .set('Authorization', 'Bearer buyer-b')
      .set('Cookie', cookie(guestA))
      .set('x-xsrf-token', csrf)
      .set('Origin', origin)
      .send({ addressId: resourceId, itemIds: [resourceId] })
      .expect(404);
    expect(cartIntegration.getCartByUserId).toHaveBeenCalledWith('buyer-b');
    expect(cartIntegration.getCartByGuestToken).not.toHaveBeenCalled();
    expect(getAddressById).toHaveBeenCalledWith(resourceId);
  });

  it('scopes wishlist deletion to the authenticated buyer', async () => {
    await request(app.getHttpServer())
      .delete(root + '/wishlist/items/' + resourceId + '?userId=buyer-a')
      .set('Authorization', 'Bearer buyer-b')
      .expect(200);
    expect(removeItem).toHaveBeenCalledWith('buyer-b', resourceId);
  });

  it('rejects a review for an order item outside the buyer scope', async () => {
    await request(app.getHttpServer())
      .post(root + '/reviews')
      .set('Authorization', 'Bearer buyer-b')
      .send({ userId: 'buyer-a', orderItemId: resourceId, rating: 5 })
      .expect(404);
    expect(createVerifiedPurchaseReview).toHaveBeenCalledWith({
      userId: 'buyer-b',
      orderItemId: resourceId,
      rating: 5,
      title: undefined,
      comment: undefined,
    });
  });
});
