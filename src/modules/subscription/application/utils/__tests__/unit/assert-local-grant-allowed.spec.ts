import { assertLocalGrantAllowed } from '../../assert-local-grant-allowed';

describe('assertLocalGrantAllowed', () => {
  function setup() {
    const tx = {};
    const invoices = {
      findLatestPendingStripeCheckout: jest.fn().mockResolvedValue(null),
    };
    const stripe = {
      retrieveCheckoutSession: jest.fn(),
      retrieveSubscription: jest.fn(),
    };
    const run = (subscriptionId?: string) =>
      assertLocalGrantAllowed(
        'shop',
        subscriptionId
          ? ({ stripeSubscriptionId: subscriptionId } as never)
          : null,
        invoices as never,
        stripe as never,
        tx as never,
      );
    return { run, invoices, stripe, tx };
  }

  it('allows grants when there is no Stripe billing', async () => {
    const { run, stripe } = setup();
    await expect(run()).resolves.toBeUndefined();
    expect(stripe.retrieveSubscription).not.toHaveBeenCalled();
  });

  it.each(['open', 'complete'])(
    'blocks a %s checkout before local grants',
    async (status) => {
      const { run, invoices, stripe } = setup();
      invoices.findLatestPendingStripeCheckout.mockResolvedValue({
        externalId: 'cs_old',
      });
      stripe.retrieveCheckoutSession.mockResolvedValue({ status });
      await expect(run()).rejects.toThrow(
        'Resolve the pending Stripe checkout',
      );
    },
  );

  it('allows an expired checkout', async () => {
    const { run, invoices, stripe } = setup();
    invoices.findLatestPendingStripeCheckout.mockResolvedValue({
      externalId: 'cs_old',
    });
    stripe.retrieveCheckoutSession.mockResolvedValue({ status: 'expired' });
    await expect(run()).resolves.toBeUndefined();
  });

  it.each(['active', 'trialing', 'past_due', 'incomplete', 'unpaid', 'paused'])(
    'blocks a %s Stripe subscription',
    async (status) => {
      const { run, stripe } = setup();
      stripe.retrieveSubscription.mockResolvedValue({ status });
      await expect(run('sub_old')).rejects.toThrow(
        'Resolve the Stripe subscription',
      );
    },
  );

  it.each(['canceled', 'incomplete_expired'])(
    'allows a terminal %s subscription',
    async (status) => {
      const { run, stripe } = setup();
      stripe.retrieveSubscription.mockResolvedValue({ status });
      await expect(run('sub_old')).resolves.toBeUndefined();
    },
  );
});
