import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HeaderResolver, I18nModule } from 'nestjs-i18n';
import { join } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { JwtResourceGuard } from '@/libs/auth/jwt-resource.guard';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { UserAuthGuard } from '@/libs/guards/user-auth-guard/user-auth.guard';
import { OidcIdentityProvisionerService } from '@/modules/auth/application/oidc-identity-provisioner.service';
import { ResponseService } from '@/libs/modules/response/response.service';
import { createNativeSchemaPipe } from '@/libs/schemas/native-schema.pipe';
import { BuyerOrdersController } from '@/modules/order/controllers/buyer-orders.controller';
import {
  CancelBuyerOrderCommand,
  ConfirmDeliveryCommand,
} from '@/modules/order/application/commands';
import {
  GetBuyerOrdersQuery,
  GetBuyerOrderStatsQuery,
  GetOrderGroupQuery,
} from '@/modules/order/application/queries';
import { BuyerAddressesController } from '@/modules/user/controllers/buyer-addresses.controller';
import {
  CreateAddressCommand,
  DeleteAddressCommand,
  SetDefaultAddressCommand,
  UpdateAddressCommand,
} from '@/modules/user/application/commands';
import {
  GetAddressByIdQuery,
  GetAddressesQuery,
} from '@/modules/user/application/queries';

describe('Buyer HTTP ownership (isolated)', () => {
  let app: INestApplication<App>;
  const root = '/api/v1/user/buyer';
  const buyerA = 'buyer-a';
  const buyerB = 'buyer-b';
  const resourceId = '11111111-1111-4111-8111-111111111111';
  const tx = {};
  const db = {
    transaction: (run: (transaction: object) => Promise<unknown>) => run(tx),
  };
  const orderRepository = {
    getBuyerOrderGroupWithDetails: jest.fn().mockResolvedValue(null),
    getOrderByIdAndUserId: jest.fn().mockResolvedValue(undefined),
    save: jest.fn(),
    createOrderStatusHistory: jest.fn(),
  };
  const inventory = { releaseOrderReservation: jest.fn() };
  const payment = { synchronize: jest.fn() };
  const events = { emit: jest.fn() };
  const addressRepository = {
    findOwnedAddressWithLocation: jest.fn().mockResolvedValue(null),
    lockOwner: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn<Promise<null>, [SQL, object]>().mockResolvedValue(null),
  };
  const getStats = jest.fn().mockResolvedValue({ total: 0 });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        I18nModule.forRoot({
          fallbackLanguage: 'en',
          loaderOptions: { path: join(__dirname, '../src/i18n/') },
          resolvers: [new HeaderResolver(['x-locale'])],
        }),
      ],
      controllers: [BuyerOrdersController, BuyerAddressesController],
      providers: [
        JwtResourceGuard,
        UserAuthGuard,
        ResponseService,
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
            allowedOrigins: ['https://storefront.example.test'],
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
        { provide: GetBuyerOrderStatsQuery, useValue: { execute: getStats } },
        { provide: GetBuyerOrdersQuery, useValue: { execute: jest.fn() } },
        {
          provide: GetOrderGroupQuery,
          useValue: new GetOrderGroupQuery(
            orderRepository as never,
            {} as never,
            {} as never,
          ),
        },
        {
          provide: CancelBuyerOrderCommand,
          useValue: new CancelBuyerOrderCommand(
            db as never,
            orderRepository as never,
            inventory as never,
            events as never,
            payment as never,
          ),
        },
        {
          provide: ConfirmDeliveryCommand,
          useValue: new ConfirmDeliveryCommand(
            db as never,
            orderRepository as never,
            events as never,
          ),
        },
        {
          provide: GetAddressByIdQuery,
          useValue: new GetAddressByIdQuery(addressRepository as never),
        },
        {
          provide: DeleteAddressCommand,
          useValue: new DeleteAddressCommand(
            addressRepository as never,
            db as never,
          ),
        },
        { provide: CreateAddressCommand, useValue: { execute: jest.fn() } },
        { provide: GetAddressesQuery, useValue: { execute: jest.fn() } },
        { provide: UpdateAddressCommand, useValue: { execute: jest.fn() } },
        { provide: SetDefaultAddressCommand, useValue: { execute: jest.fn() } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createNativeSchemaPipe());
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(['/orders/stats', '/addresses/' + resourceId])(
    'rejects anonymous access to %s',
    async (path) => {
      await request(app.getHttpServer())
        .get(root + path)
        .expect(401);
      expect(getStats).not.toHaveBeenCalled();
      expect(
        addressRepository.findOwnedAddressWithLocation,
      ).not.toHaveBeenCalled();
    },
  );

  it.each([buyerA, buyerB])(
    'derives order group ownership from %s',
    async (buyer) => {
      await request(app.getHttpServer())
        .get(root + '/orders/' + resourceId + '?userId=foreign')
        .set('Authorization', 'Bearer ' + buyer)
        .expect(404);
      expect(
        orderRepository.getBuyerOrderGroupWithDetails,
      ).toHaveBeenCalledWith(resourceId, buyer, 'en');
    },
  );

  it.each(['cancel', 'confirm-delivery'])(
    'rejects foreign order %s before persistence',
    async (operation) => {
      await request(app.getHttpServer())
        .post(root + '/orders/' + resourceId + '/' + operation)
        .set('Authorization', 'Bearer ' + buyerB)
        .send({ reason: 'test', userId: buyerA })
        .expect(404);
      expect(orderRepository.getOrderByIdAndUserId).toHaveBeenCalledWith(
        resourceId,
        buyerB,
        { tx, lock: true },
      );
      expect(orderRepository.save).not.toHaveBeenCalled();
      expect(orderRepository.createOrderStatusHistory).not.toHaveBeenCalled();
      expect(inventory.releaseOrderReservation).not.toHaveBeenCalled();
      expect(payment.synchronize).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    },
  );

  it('rejects malformed order IDs before repository access', async () => {
    await request(app.getHttpServer())
      .post(root + '/orders/not-a-uuid/cancel')
      .set('Authorization', 'Bearer ' + buyerB)
      .send({})
      .expect(400);
    expect(orderRepository.getOrderByIdAndUserId).not.toHaveBeenCalled();
  });

  it('rejects non-string cancellation reasons before persistence', async () => {
    await request(app.getHttpServer())
      .post(root + '/orders/' + resourceId + '/cancel')
      .set('Authorization', 'Bearer ' + buyerB)
      .send({ reason: 123 })
      .expect(400);
    expect(orderRepository.getOrderByIdAndUserId).not.toHaveBeenCalled();
  });

  it.each([buyerA, buyerB])(
    'scopes address reads to %s',
    async (buyer) => {
      await request(app.getHttpServer())
        .get(root + '/addresses/' + resourceId + '?userId=foreign')
        .set('Authorization', 'Bearer ' + buyer)
        .expect(404);
      expect(
        addressRepository.findOwnedAddressWithLocation,
      ).toHaveBeenCalledWith(resourceId, buyer);
    },
  );

  it('scopes the address delete SQL predicate to the authenticated buyer', async () => {
    await request(app.getHttpServer())
      .delete(root + '/addresses/' + resourceId + '?userId=' + buyerA)
      .set('Authorization', 'Bearer ' + buyerB)
      .expect(404);
    expect(addressRepository.lockOwner).toHaveBeenCalledWith(buyerB, tx);
    expect(addressRepository.delete).toHaveBeenCalledTimes(1);
    const [predicate, transaction] = addressRepository.delete.mock.calls[0];
    const query = new PgDialect().sqlToQuery(predicate);
    expect(query.sql).toContain('"user_id"');
    expect(query.params).toEqual([resourceId, buyerB]);
    expect(transaction).toBe(tx);
  });
});
