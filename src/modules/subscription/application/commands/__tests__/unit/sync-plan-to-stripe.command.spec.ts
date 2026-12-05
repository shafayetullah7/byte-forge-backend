import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SubscriptionIntervalEnum } from '@/_db/drizzle/enum/subscription-interval.enum';
import { StripeClientService } from '@/libs/gateways/stripe/stripe-client.service';
import { SubscriptionPlanRepository } from '../../../../repositories/subscription-plan.repository';
import { SyncPlanToStripeCommand } from '../../sync-plan-to-stripe.command';

describe('SyncPlanToStripeCommand', () => {
  const planId = 'plan-1';
  const basePlan = {
    id: planId,
    name: 'Monthly Seller',
    description: null,
    interval: SubscriptionIntervalEnum.MONTH,
    priceBdt: '499.00',
    isActiveForNew: true,
    isRetired: false,
    stripeProductId: null,
    stripePriceId: null,
    previousStripePriceIds: [],
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  let repository: jest.Mocked<
    Pick<SubscriptionPlanRepository, 'findById' | 'update'>
  >;
  let stripeClientService: { requireConfigured: jest.Mock };
  let stripe: {
    products: { create: jest.Mock };
    prices: { create: jest.Mock; retrieve: jest.Mock; update: jest.Mock };
  };
  let command: SyncPlanToStripeCommand;

  beforeEach(() => {
    stripe = {
      products: { create: jest.fn() },
      prices: {
        create: jest.fn(),
        retrieve: jest.fn(),
        update: jest.fn(),
      },
    };
    stripeClientService = {
      requireConfigured: jest.fn().mockReturnValue(stripe),
    };
    repository = {
      findById: jest.fn(),
      update: jest.fn(),
    };
    command = new SyncPlanToStripeCommand(
      repository as unknown as SubscriptionPlanRepository,
      stripeClientService as unknown as StripeClientService,
      {
        transaction: async (callback: (tx: object) => Promise<unknown>) =>
          callback({}),
      } as never,
    );
  });

  it('throws when Stripe is not configured', async () => {
    stripeClientService.requireConfigured.mockImplementation(() => {
      throw new BadRequestException('Stripe is not configured');
    });

    await expect(command.execute(planId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws when plan is missing', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(command.execute(planId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('creates Stripe product and price on first sync', async () => {
    repository.findById.mockResolvedValue(basePlan);
    stripe.products.create.mockResolvedValue({ id: 'prod_1' });
    stripe.prices.create.mockResolvedValue({ id: 'price_1' });
    repository.update.mockResolvedValueOnce({
      ...basePlan,
      stripeProductId: 'prod_1',
      stripePriceId: 'price_1',
    });

    const result = await command.execute(planId);

    expect(stripe.products.create).toHaveBeenCalled();
    expect(stripe.prices.create).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_1',
        currency: 'bdt',
        unit_amount: 49900,
      }),
      expect.objectContaining({
        idempotencyKey: expect.any(String) as unknown,
      }),
    );
    expect(result.stripeProductId).toBe('prod_1');
    expect(result.stripePriceId).toBe('price_1');
  });

  it('skips price creation when existing Stripe price still matches', async () => {
    repository.findById.mockResolvedValue({
      ...basePlan,
      stripeProductId: 'prod_1',
      stripePriceId: 'price_1',
    });
    stripe.prices.retrieve.mockResolvedValue({
      id: 'price_1',
      active: true,
      currency: 'bdt',
      unit_amount: 49900,
      product: 'prod_1',
      recurring: { interval: 'month', interval_count: 1 },
    });

    const result = await command.execute(planId);

    expect(stripe.prices.create).not.toHaveBeenCalled();
    expect(result.stripePriceId).toBe('price_1');
  });

  it('creates a new price and archives the old one when amount changes', async () => {
    repository.findById.mockResolvedValue({
      ...basePlan,
      priceBdt: '599.00',
      stripeProductId: 'prod_1',
      stripePriceId: 'price_old',
    });
    stripe.prices.retrieve.mockResolvedValue({
      id: 'price_old',
      active: true,
      currency: 'bdt',
      unit_amount: 49900,
      product: 'prod_1',
      recurring: { interval: 'month', interval_count: 1 },
    });
    stripe.prices.create.mockResolvedValue({ id: 'price_new' });
    repository.update.mockResolvedValue({
      ...basePlan,
      priceBdt: '599.00',
      stripeProductId: 'prod_1',
      stripePriceId: 'price_new',
      previousStripePriceIds: ['price_old'],
    });

    const result = await command.execute(planId);

    expect(repository.update).toHaveBeenCalledWith(
      planId,
      expect.objectContaining({ previousStripePriceIds: ['price_old'] }),
      expect.anything(),
    );
    expect(repository.update.mock.invocationCallOrder[0]).toBeLessThan(
      stripe.prices.update.mock.invocationCallOrder[0],
    );
    expect(stripe.prices.update).toHaveBeenCalledWith('price_old', {
      active: false,
    });
    expect(stripe.prices.create).toHaveBeenCalledWith(
      expect.objectContaining({ unit_amount: 59900 }),
      expect.objectContaining({
        idempotencyKey: expect.any(String) as unknown,
      }),
    );
    expect(result.stripePriceId).toBe('price_new');
  });

  it('does not archive an old price if the replacement creation fails', async () => {
    repository.findById.mockResolvedValue({
      ...basePlan,
      stripeProductId: 'prod_1',
      stripePriceId: 'price_old',
    });
    stripe.prices.retrieve.mockResolvedValue({ active: false });
    stripe.prices.create.mockRejectedValue(new Error('Stripe unavailable'));

    await expect(command.execute(planId)).rejects.toThrow('Stripe unavailable');
    expect(repository.update).not.toHaveBeenCalled();
    expect(stripe.prices.update).not.toHaveBeenCalled();
  });

  it('retries archival after a replacement has already been committed', async () => {
    repository.findById.mockResolvedValue({
      ...basePlan,
      stripeProductId: 'prod_1',
      stripePriceId: 'price_new',
      previousStripePriceIds: ['price_old'],
    });
    stripe.prices.retrieve.mockResolvedValue({
      id: 'price_new',
      product: 'prod_1',
      active: true,
      currency: 'bdt',
      unit_amount: 49900,
      recurring: { interval: 'month', interval_count: 1 },
    });
    stripe.prices.update.mockRejectedValueOnce(new Error('Archive failed'));

    await expect(command.execute(planId)).rejects.toThrow('Archive failed');
    await expect(command.execute(planId)).resolves.toMatchObject({
      stripePriceId: 'price_new',
    });
    expect(stripe.prices.create).not.toHaveBeenCalled();
    expect(stripe.prices.update).toHaveBeenCalledTimes(2);
  });

  it('uses the same creation keys when the local write fails and is retried', async () => {
    repository.findById.mockResolvedValue(basePlan);
    stripe.products.create.mockResolvedValue({ id: 'prod_1' });
    stripe.prices.create.mockResolvedValue({ id: 'price_1' });
    repository.update
      .mockRejectedValueOnce(new Error('Database unavailable'))
      .mockResolvedValueOnce({
        ...basePlan,
        stripeProductId: 'prod_1',
        stripePriceId: 'price_1',
      });

    await expect(command.execute(planId)).rejects.toThrow(
      'Database unavailable',
    );
    await command.execute(planId);
    expect(stripe.products.create.mock.calls[0]).toEqual(
      stripe.products.create.mock.calls[1],
    );
    expect(stripe.prices.create.mock.calls[0]).toEqual(
      stripe.prices.create.mock.calls[1],
    );
  });
});
