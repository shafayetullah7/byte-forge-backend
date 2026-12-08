import {
  INestApplication,
  UnauthorizedException,
  VersioningType,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import cookieParser = require('cookie-parser');
import { JwtResourceGuard } from '@/libs/auth/jwt-resource.guard';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { UserAuthGuard } from '@/libs/guards/user-auth-guard/user-auth.guard';
import { EmailVerifiedGuard } from '@/libs/guards/email-verified-guard/email-verified.guard';
import { VerifiedUserAuthGuard } from '@/libs/guards/verified-user-auth-guard/verified-user-auth.guard';
import { SellerShopGuard } from '@/libs/guards/seller-shop-guard/seller-shop.guard';
import { OidcIdentityProvisionerService } from '@/modules/auth/application/oidc-identity-provisioner.service';
import { ShopQueryService } from '@/modules/shop/application/queries';
import { SellerOrdersController } from '@/modules/order/controllers/seller-orders.controller';
import {
  CancelSellerOrderCommand,
  ShipSellerOrderCommand,
  UpdateSellerOrderStatusCommand,
} from '@/modules/order/application/commands';
import {
  GetSellerOrderQuery,
  GetSellerOrderStatsQuery,
  ListSellerOrdersQuery,
} from '@/modules/order/application/queries';
import { ResponseService } from '@/libs/modules/response/response.service';
import { HeaderResolver, I18nModule } from 'nestjs-i18n';
import { join } from 'node:path';
import { createNativeSchemaPipe } from '@/libs/schemas/native-schema.pipe';

describe('Seller order HTTP authorization (isolated)', () => {
  let app: INestApplication<App>;
  const origin = 'https://storefront.example.test';
  const root = '/api/v1/user/seller/orders';
  const orderId = '11111111-1111-4111-8111-111111111111';
  const seller = 'seller-a';
  const other = 'seller-b';
  const shop = { id: 'shop-a', ownerId: seller, status: 'ACTIVE' };
  const otherShop = { id: 'shop-b', ownerId: other, status: 'ACTIVE' };
  const verifyAccessToken = jest.fn((token: string) => {
    if (![seller, other, 'buyer', 'unverified', 'mismatch'].includes(token)) {
      throw new UnauthorizedException('Invalid access token');
    }
    return Promise.resolve({ payload: { sub: token } });
  });
  const resolveFromToken = jest.fn(({ sub }: { sub: string }) =>
    Promise.resolve({
      id: sub,
      emailVerifiedAt: sub === 'unverified' ? null : new Date(0),
    }),
  );
  const getShopByOwnerId = jest.fn((id: string) =>
    Promise.resolve(
      id === seller
        ? shop
        : id === other || id === 'mismatch'
          ? otherShop
          : null,
    ),
  );
  const getStats = jest.fn().mockResolvedValue({ total: 0 });
  const getSellerOrderDetail = jest.fn().mockResolvedValue(null);
  const getOrder = new GetSellerOrderQuery(
    { getSellerOrderDetail } as never,
    {} as never,
    {} as never,
  );
  const cancel = jest
    .fn<Promise<{ id: string }>, [unknown, string, string, unknown, unknown]>()
    .mockResolvedValue({ id: orderId });
  const list = jest.fn().mockResolvedValue({ orders: [], total: 0 });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        I18nModule.forRoot({
          fallbackLanguage: 'en',
          loaderOptions: { path: join(__dirname, '../src/i18n/') },
          resolvers: [new HeaderResolver(['x-locale'])],
        }),
      ],
      controllers: [SellerOrdersController],
      providers: [
        JwtResourceGuard,
        UserAuthGuard,
        EmailVerifiedGuard,
        VerifiedUserAuthGuard,
        SellerShopGuard,
        ResponseService,
        { provide: OidcJwksClientService, useValue: { verifyAccessToken } },
        {
          provide: AppConfigService,
          useValue: {
            allowedOrigins: [origin],
            oidcIssuer: 'https://identity.example.test',
            oidcDefaultResource: 'https://api.example.test',
          },
        },
        {
          provide: OidcIdentityProvisionerService,
          useValue: { resolveFromToken },
        },
        { provide: ShopQueryService, useValue: { getShopByOwnerId } },
        { provide: GetSellerOrderStatsQuery, useValue: { execute: getStats } },
        { provide: GetSellerOrderQuery, useValue: getOrder },
        { provide: ListSellerOrdersQuery, useValue: { execute: list } },
        { provide: CancelSellerOrderCommand, useValue: { execute: cancel } },
        { provide: ShipSellerOrderCommand, useValue: { execute: jest.fn() } },
        {
          provide: UpdateSellerOrderStatusCommand,
          useValue: { execute: jest.fn() },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(createNativeSchemaPipe());
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects anonymous access without invoking the seller query', async () => {
    await request(app.getHttpServer())
      .get(root + '/stats')
      .expect(401);
    expect(getStats).not.toHaveBeenCalled();
    expect(verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects an invalid bearer token', async () => {
    await request(app.getHttpServer())
      .get(root + '/stats')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
    expect(getStats).not.toHaveBeenCalled();
  });

  it.each(['buyer', 'unverified', 'mismatch'])(
    'rejects a seller request from %s without invoking the query',
    async (identity) => {
      await request(app.getHttpServer())
        .get(root + '/stats')
        .set('Authorization', 'Bearer ' + identity)
        .expect(403);
      expect(getStats).not.toHaveBeenCalled();
    },
  );

  it('uses the authenticated shop rather than a caller-supplied shop ID', async () => {
    await request(app.getHttpServer())
      .get(root + '/stats?shopId=shop-b')
      .set('Authorization', 'Bearer ' + seller)
      .expect(200);
    expect(getStats).toHaveBeenCalledWith(shop.id);

    await request(app.getHttpServer())
      .get(root + '/stats?shopId=shop-a')
      .set('Authorization', 'Bearer ' + other)
      .expect(200);
    expect(getStats).toHaveBeenLastCalledWith(otherShop.id);
  });

  it.each([seller, other])(
    'returns not-found for an order outside the shop of %s',
    async (identity) => {
      await request(app.getHttpServer())
        .get(root + '/' + orderId)
        .set('Authorization', 'Bearer ' + identity)
        .expect(404);
      expect(getSellerOrderDetail).toHaveBeenCalledWith(
        orderId,
        identity === seller ? shop.id : otherShop.id,
      );
    },
  );

  it('rejects cookie-authenticated mutations without a CSRF header', async () => {
    await request(app.getHttpServer())
      .patch(root + '/' + orderId + '/cancel')
      .set('Cookie', 'bfAccessToken=seller-a; bf-xsrf-token=fixture')
      .set('Origin', origin)
      .send({ reason: 'test' })
      .expect(403);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('rejects cross-origin cookie mutations even with a matching token', async () => {
    await request(app.getHttpServer())
      .patch(root + '/' + orderId + '/cancel')
      .set('Cookie', 'bfAccessToken=seller-a; bf-xsrf-token=fixture')
      .set('Origin', 'https://foreign.example.test')
      .set('x-xsrf-token', 'fixture')
      .send({ reason: 'test' })
      .expect(403);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('rejects malformed mutation input before the command runs', async () => {
    await request(app.getHttpServer())
      .patch(root + '/' + orderId + '/cancel')
      .set('Authorization', 'Bearer ' + seller)
      .send({ reason: '' })
      .expect(400);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('accepts explicit bearer authorization without ambient CSRF cookies', async () => {
    await request(app.getHttpServer())
      .patch(root + '/' + orderId + '/cancel')
      .set('Authorization', 'Bearer ' + other)
      .send({ reason: 'test' })
      .expect(200);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0].slice(0, 4)).toEqual([
      otherShop,
      orderId,
      other,
      { reason: 'test', expectedUpdatedAt: undefined },
    ]);
  });

  it('forwards verified actor and shop on a valid cookie mutation', async () => {
    await request(app.getHttpServer())
      .patch(root + '/' + orderId + '/cancel')
      .set('Cookie', 'bfAccessToken=seller-a; bf-xsrf-token=fixture')
      .set('Origin', origin)
      .set('x-xsrf-token', 'fixture')
      .send({ reason: 'test' })
      .expect(200);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel.mock.calls[0].slice(0, 4)).toEqual([
      shop,
      orderId,
      seller,
      { reason: 'test', expectedUpdatedAt: undefined },
    ]);
  });
});
