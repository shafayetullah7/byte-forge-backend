import { SubscriptionBillingProviderEnum } from '@/_db/drizzle/enum/subscription-billing-provider.enum';
import { CheckoutSessionCompletedHandler } from '../../webhook-handlers/checkout-session-completed.handler';
import { InvoicePaidHandler } from '../../webhook-handlers/invoice-paid.handler';

describe('Stripe initial payment reconciliation', () => {
  const tx = {};
  const shopId = 'shop';
  const planId = 'plan';
  const now = 1796083200;
  const subscription = {
    id: 'sub_new',
    status: 'active',
    customer: 'cus_new',
    cancel_at_period_end: false,
    metadata: { shopId, planId, checkoutAttemptId: 'attempt' },
    items: {
      data: [
        { current_period_start: now, current_period_end: now + 2678400 },
      ],
    },
  };
  const checkoutEvent = {
    created: now,
    data: {
      object: {
        id: 'cs_new',
        subscription: 'sub_new',
        payment_status: 'paid',
        currency: 'bdt',
        amount_total: 49900,
        metadata: { planId, checkoutAttemptId: 'attempt' },
      },
    },
  };
  const invoiceEvent = {
    data: {
      object: {
        id: 'in_new',
        status: 'paid',
        currency: 'bdt',
        amount_paid: 49900,
        billing_reason: 'subscription_create',
        subscription: 'sub_new',
        hosted_invoice_url: 'https://invoice.example.invalid',
        period_start: now,
        period_end: now + 2678400,
      },
    },
  };

  function setup() {
    let attempt = {
      id: 'attempt',
      shopId,
      planId,
      provider: SubscriptionBillingProviderEnum.STRIPE,
      externalId: null as string | null,
      status: 'PENDING',
      metadata: {} as Record<string, unknown>,
    };
    const context = {
      retrieveShopSubscription: jest.fn().mockResolvedValue(subscription),
      resolvePlanIdFromEvent: jest.fn().mockReturnValue(planId),
    };
    const shops = { applyStripeState: jest.fn() };
    const invoices = {
      findByProviderAndExternalId: jest.fn().mockResolvedValue(null),
      findById: jest.fn(() => Promise.resolve(attempt)),
      create: jest.fn(),
      update: jest.fn((_id: string, patch: Partial<typeof attempt>) => {
        attempt = { ...attempt, ...patch };
        return Promise.resolve(attempt);
      }),
    };
    const checkout = new CheckoutSessionCompletedHandler(
      context as never,
      shops as never,
      invoices as never,
    );
    const invoice = new InvoicePaidHandler(
      context as never,
      shops as never,
      invoices as never,
    );
    return {
      checkout,
      invoice,
      context,
      shops,
      invoices,
      getAttempt: () => attempt,
    };
  }

  it('does not grant entitlement or record payment for unpaid checkout', async () => {
    const s = setup();
    await s.checkout.handle(
      {
        ...checkoutEvent,
        data: {
          object: { ...checkoutEvent.data.object, payment_status: 'unpaid' },
        },
      } as never,
      shopId,
      tx as never,
    );
    expect(s.context.retrieveShopSubscription).not.toHaveBeenCalled();
    expect(s.shops.applyStripeState).not.toHaveBeenCalled();
    expect(s.invoices.update).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'reconciles both paid events into one attempt (invoice first: %s)',
    async (invoiceFirst) => {
      const s = setup();
      const checkout = () =>
        s.checkout.handle(checkoutEvent as never, shopId, tx as never);
      const invoice = () =>
        s.invoice.handle(invoiceEvent as never, shopId, tx as never);
      if (invoiceFirst) {
        await invoice();
        await checkout();
      } else {
        await checkout();
        await invoice();
      }
      expect(s.getAttempt()).toMatchObject({
        status: 'PAID',
        externalId: 'cs_new',
        amountBdt: '499.00',
        receiptUrl: 'https://invoice.example.invalid',
        metadata: {
          stripeInvoiceId: 'in_new',
          checkoutSessionId: 'cs_new',
        },
      });
      expect(s.invoices.create).not.toHaveBeenCalled();
    },
  );
});
