import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { SubscriptionStatusEnum } from '@/_db/drizzle/enum/subscription-status.enum';
import { ShopSubscriptionRepository } from '../../shop-subscription.repository';

describe('ShopSubscriptionRepository Stripe state guards', () => {
  const data = {
    status: SubscriptionStatusEnum.ACTIVE,
    currentPeriodEnd: new Date('2099-01-01T00:00:00Z'),
    billingProvider: SubscriptionBillingProviderEnum.STRIPE,
    stripeSubscriptionId: 'sub_new',
  };
  const tx = {} as never;

  function setup(existing: unknown) {
    const repository = new ShopSubscriptionRepository({} as never);
    jest
      .spyOn(repository, 'findByShopId')
      .mockResolvedValue(existing as never);
    const upsert = jest
      .spyOn(repository, 'upsertByShopId')
      .mockResolvedValue({} as never);
    return { repository, upsert };
  }

  it('does not initialize an entitlement from an update event alone', async () => {
    const { repository, upsert } = setup(null);
    await repository.applyStripeState('shop', data, tx);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('ignores events from a different historical agreement', async () => {
    const { repository, upsert } = setup({
      stripeSubscriptionId: 'sub_current',
      billingProvider: SubscriptionBillingProviderEnum.STRIPE,
    });
    await repository.applyStripeState('shop', data, tx);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('preserves local grants against the previous agreement', async () => {
    const { repository, upsert } = setup({
      stripeSubscriptionId: 'sub_new',
      billingProvider: SubscriptionBillingProviderEnum.COUPON,
    });
    await repository.applyStripeState('shop', data, tx, true, true);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('allows a confirmed replacement after expiry', async () => {
    const { repository, upsert } = setup({
      stripeSubscriptionId: 'sub_old',
      currentPeriodEnd: new Date('2000-01-01T00:00:00Z'),
      billingProvider: SubscriptionBillingProviderEnum.STRIPE,
    });
    await repository.applyStripeState('shop', data, tx, true, true);
    expect(upsert).toHaveBeenCalledWith('shop', data, tx);
  });
});
