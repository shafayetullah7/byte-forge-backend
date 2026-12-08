import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { SubscriptionIntervalEnum } from '@/_db/drizzle/enum/subscription-interval.enum';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { StripeSubscriptionProvider } from '../../../../infrastructure/providers/stripe-subscription.provider';
import { ShopSubscriptionRepository } from '../../../../repositories/shop-subscription.repository';
import { SubscriptionInvoiceRepository } from '../../../../repositories/subscription-invoice.repository';
import { SubscriptionPlanRepository } from '../../../../repositories/subscription-plan.repository';
import { CreateSellerSubscriptionCheckoutCommand } from '../../create-seller-subscription-checkout.command';

describe('CreateSellerSubscriptionCheckoutCommand', () => {
  const shopId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  const planId = '33333333-3333-4333-8333-333333333333';

  const plan = {
    id: planId,
    name: 'Monthly',
    description: null,
    interval: SubscriptionIntervalEnum.MONTH,
    priceBdt: '499.00',
    isActiveForNew: true,
    isRetired: false,
    stripeProductId: 'prod_1',
    stripePriceId: 'price_1',
    previousStripePriceIds: [],
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let db: {
    transaction: jest.Mock;
    client: { select: jest.Mock };
  };
  let shopSubscriptionRepository: {
    acquireShopLock: jest.Mock;
    findByShopId: jest.Mock;
  };
  let subscriptionPlanRepository: { findById: jest.Mock };
  let subscriptionInvoiceRepository: {
    findPendingStripeCheckouts: jest.Mock;
    create: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
  };
  let stripeSubscriptionProvider: {
    assertPriceMatchesPlan: jest.Mock;
    createSubscriptionCheckoutSession: jest.Mock;
    retrieveCheckoutSession: jest.Mock;
    retrieveSubscription: jest.Mock;
  };
  let command: CreateSellerSubscriptionCheckoutCommand;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-01T00:00:00.000Z'));
    db = {
      transaction: jest.fn((callback: (tx: object) => Promise<unknown>) =>
        callback({}),
      ),
      client: {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockReturnValue({
                execute: jest
                  .fn()
                  .mockResolvedValue([{ email: 'seller@example.com' }]),
              }),
            }),
          }),
        }),
      },
    };

    shopSubscriptionRepository = {
      acquireShopLock: jest.fn().mockResolvedValue(undefined),
      findByShopId: jest.fn().mockResolvedValue(null),
    };

    subscriptionPlanRepository = {
      findById: jest.fn().mockResolvedValue(plan),
    };

    let invoice: Record<string, unknown> | undefined;
    subscriptionInvoiceRepository = {
      findPendingStripeCheckouts: jest.fn(() =>
        Promise.resolve(invoice ? [invoice] : []),
      ),
      create: jest.fn((data: Record<string, unknown>) => {
        invoice = { ...data, id: 'invoice-1', createdAt: new Date() };
        return Promise.resolve(invoice);
      }),
      findById: jest.fn(() => Promise.resolve(invoice)),
      update: jest.fn().mockResolvedValue({ id: 'invoice-1' }),
    };

    stripeSubscriptionProvider = {
      assertPriceMatchesPlan: jest.fn().mockResolvedValue(undefined),
      createSubscriptionCheckoutSession: jest.fn().mockResolvedValue({
        url: 'https://checkout.stripe.com/c/pay/cs_test_123',
        sessionId: 'cs_test_123',
      }),
      retrieveCheckoutSession: jest.fn(),
      retrieveSubscription: jest.fn(),
    };

    command = new CreateSellerSubscriptionCheckoutCommand(
      db as unknown as DrizzleService,
      shopSubscriptionRepository as unknown as ShopSubscriptionRepository,
      subscriptionPlanRepository as unknown as SubscriptionPlanRepository,
      subscriptionInvoiceRepository as unknown as SubscriptionInvoiceRepository,
      stripeSubscriptionProvider as unknown as StripeSubscriptionProvider,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates a Stripe checkout session under shop lock', async () => {
    const result = await command.execute(shopId, userId, { planId });

    expect(shopSubscriptionRepository.acquireShopLock).toHaveBeenCalledWith(
      shopId,
      expect.anything(),
    );
    expect(
      stripeSubscriptionProvider.createSubscriptionCheckoutSession,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        shopId,
        planId,
        stripePriceId: 'price_1',
        customerEmail: 'seller@example.com',
        checkoutAttemptId: 'invoice-1',
      }),
    );
    expect(subscriptionPlanRepository.findById).toHaveBeenCalledWith(
      planId,
      expect.anything(),
      'share',
    );
    expect(
      stripeSubscriptionProvider.assertPriceMatchesPlan,
    ).toHaveBeenCalledWith(plan);
    expect(subscriptionInvoiceRepository.create).toHaveBeenCalled();
    expect(subscriptionInvoiceRepository.update).toHaveBeenCalledWith(
      'invoice-1',
      expect.objectContaining({ externalId: 'cs_test_123' }),
      expect.anything(),
    );
    expect(result.url).toContain('checkout.stripe.com');
    expect(result.sessionId).toBe('cs_test_123');
  });

  it('returns existing open checkout session when one is pending', async () => {
    const now = new Date();
    subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue([
      {
        id: 'old',
        shopId,
        externalId: 'cs_test_existing',
        planId,
        createdAt: new Date(now.getTime() - 60 * 60 * 1000),
        metadata: { planId, stripePriceId: 'price_1' },
      },
    ]);
    stripeSubscriptionProvider.retrieveCheckoutSession.mockResolvedValue({
      id: 'cs_test_existing',
      mode: 'subscription',
      metadata: { domain: 'subscription', shopId, planId },
      status: 'open',
      url: 'https://checkout.stripe.com/c/pay/cs_test_existing',
    });

    const result = await command.execute(shopId, userId, { planId });

    expect(
      stripeSubscriptionProvider.createSubscriptionCheckoutSession,
    ).not.toHaveBeenCalled();
    expect(result.sessionId).toBe('cs_test_existing');
  });

  it.each(['open', 'expired'])(
    'rejects a %s checkout belonging to a different shop',
    async (status) => {
      subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue(
        [
          {
            id: 'old',
            shopId,
            planId,
            externalId: 'cs_old',
            metadata: { stripePriceId: 'price_1' },
          },
        ],
      );
      stripeSubscriptionProvider.retrieveCheckoutSession.mockResolvedValue({
        id: 'cs_old',
        status,
        mode: 'subscription',
        metadata: { domain: 'subscription', shopId: 'foreign-shop', planId },
        url: 'https://checkout.stripe.com/session',
      });

      await expect(
        command.execute(shopId, userId, { planId }),
      ).rejects.toThrow('Checkout attempt requires reconciliation');
      expect(subscriptionInvoiceRepository.update).not.toHaveBeenCalled();
      expect(subscriptionInvoiceRepository.create).not.toHaveBeenCalled();
    },
  );

  it('rejects a durable checkout with a mismatched attempt ID', async () => {
    subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue([
      {
        id: 'old',
        shopId,
        planId,
        externalId: 'cs_old',
        metadata: { stripePriceId: 'price_1', inputHash: 'hash' },
      },
    ]);
    stripeSubscriptionProvider.retrieveCheckoutSession.mockResolvedValue({
      id: 'cs_old',
      mode: 'subscription',
      status: 'open',
      metadata: {
        domain: 'subscription',
        shopId,
        planId,
        checkoutAttemptId: 'other-attempt',
      },
      url: 'https://checkout.stripe.com/session',
    });

    await expect(command.execute(shopId, userId, { planId })).rejects.toThrow(
      'Checkout attempt requires reconciliation',
    );
    expect(subscriptionInvoiceRepository.create).not.toHaveBeenCalled();
  });

  it('rejects retired or unsynced plans', async () => {
    subscriptionPlanRepository.findById.mockResolvedValue({
      ...plan,
      isRetired: true,
    });

    await expect(
      command.execute(shopId, userId, { planId }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects checkout while subscription is active', async () => {
    shopSubscriptionRepository.findByShopId.mockResolvedValue({
      currentPeriodEnd: new Date('2026-12-01T00:00:00.000Z'),
    });

    await expect(
      command.execute(shopId, userId, { planId }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws when plan is missing', async () => {
    subscriptionPlanRepository.findById.mockResolvedValue(null);

    await expect(
      command.execute(shopId, userId, { planId }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('blocks complete sessions awaiting webhook reconciliation', async () => {
    subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue([
      { id: 'old', shopId, externalId: 'cs_old', planId },
    ]);
    stripeSubscriptionProvider.retrieveCheckoutSession.mockResolvedValue({
      id: 'cs_old',
      mode: 'subscription',
      metadata: { domain: 'subscription', shopId, planId },
      status: 'complete',
    });
    await expect(command.execute(shopId, userId, { planId })).rejects.toThrow(
      ConflictException,
    );
    expect(
      stripeSubscriptionProvider.createSubscriptionCheckoutSession,
    ).not.toHaveBeenCalled();
  });

  it('voids expired attempts before creating a new checkout', async () => {
    subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue([
      { id: 'old', shopId, externalId: 'cs_old', planId },
    ]);
    stripeSubscriptionProvider.retrieveCheckoutSession.mockResolvedValue({
      id: 'cs_old',
      mode: 'subscription',
      metadata: { domain: 'subscription', shopId, planId },
      status: 'expired',
    });
    await command.execute(shopId, userId, { planId });
    expect(subscriptionInvoiceRepository.update).toHaveBeenCalledWith(
      'old',
      { status: 'VOID' },
      expect.anything(),
    );
  });

  it.each(['active', 'trialing', 'past_due', 'paused', 'unpaid', 'incomplete'])(
    'blocks checkout while Stripe subscription is %s',
    async (status) => {
      shopSubscriptionRepository.findByShopId.mockResolvedValue({
        stripeSubscriptionId: 'sub_old',
        currentPeriodEnd: null,
      });
      stripeSubscriptionProvider.retrieveSubscription.mockResolvedValue({
        status,
      });
      await expect(command.execute(shopId, userId, { planId })).rejects.toThrow(
        ConflictException,
      );
      expect(subscriptionInvoiceRepository.create).not.toHaveBeenCalled();
    },
  );

  it('retries the same durable attempt after a failed session-record write', async () => {
    subscriptionInvoiceRepository.update.mockRejectedValueOnce(
      new Error('Database unavailable'),
    );
    await expect(command.execute(shopId, userId, { planId })).rejects.toThrow(
      'Database unavailable',
    );

    await expect(
      command.execute(shopId, userId, { planId }),
    ).resolves.toMatchObject({ sessionId: 'cs_test_123' });
    expect(subscriptionInvoiceRepository.create).toHaveBeenCalledTimes(1);
    expect(
      stripeSubscriptionProvider.createSubscriptionCheckoutSession,
    ).toHaveBeenCalledTimes(2);
    const calls =
      stripeSubscriptionProvider.createSubscriptionCheckoutSession.mock.calls;
    expect(calls[0]).toEqual(calls[1]);
  });

  it('rejects multiple unresolved pending checkouts', async () => {
    subscriptionInvoiceRepository.findPendingStripeCheckouts.mockResolvedValue([
      {
        id: 'first',
        shopId,
        planId,
        externalId: 'cs_first',
        metadata: { stripePriceId: 'price_1' },
      },
      {
        id: 'second',
        shopId,
        planId,
        externalId: 'cs_second',
        metadata: { stripePriceId: 'price_1' },
      },
    ]);
    stripeSubscriptionProvider.retrieveCheckoutSession.mockImplementation(
      (id: string) =>
        Promise.resolve({
          id,
          status: 'open',
          mode: 'subscription',
          metadata: { domain: 'subscription', shopId, planId },
          url: 'https://checkout.stripe.com/session',
        }),
    );
    await expect(command.execute(shopId, userId, { planId })).rejects.toThrow(
      'Multiple Stripe checkouts require reconciliation',
    );
    expect(subscriptionInvoiceRepository.create).not.toHaveBeenCalled();
  });
});
