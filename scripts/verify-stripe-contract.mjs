// Compare the real Stripe SDK's wire contract through loopback only.
// All requests are synthetic; no Stripe credentials or remote API calls.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
require('tsconfig-paths').register({
  baseUrl: resolve('dist'),
  paths: { '@/*': ['*'], '@/libs/*': ['libs/*'], '@/modules/*': ['modules/*'] },
});
const Stripe = require('stripe');
const { createStripeClient, constructStripeWebhookEvent } = require('../dist/libs/gateways/stripe/stripe-sdk');
const { StripeSubscriptionProvider } = require('../dist/modules/subscription/infrastructure/providers/stripe-subscription.provider');
const { SyncPlanToStripeCommand } = require('../dist/modules/subscription/application/commands/sync-plan-to-stripe.command');
const { StripeSubscriptionWebhookContextService } = require('../dist/modules/subscription/infrastructure/stripe/stripe-subscription-webhook-context.service');
const { resolveInvoiceSubscriptionId, getSubscriptionPeriodBounds, stripeInvoiceAmountBdt } = require('../dist/modules/subscription/infrastructure/stripe/stripe-webhook.util');

const [mode, fixturePath, expectedVersion] = process.argv.slice(2);
assert.ok(['capture', 'verify'].includes(mode) && fixturePath && expectedVersion);
assert.equal(createStripeClient('sk_test_offline_fixture').getApiField('version'), expectedVersion);
const metadata = { domain: 'subscription', shopId: 'shop_fixture', planId: 'plan_fixture' };
const subscription = {
  id: 'sub_fixture', object: 'subscription', customer: 'cus_fixture',
  cancel_at_period_end: false, metadata,
  items: { data: [{ current_period_start: 1796083200, current_period_end: 1798761600 }] },
};
const checkout = {
  id: 'cs_test_fixture', object: 'checkout.session', url: 'https://example.invalid/checkout',
  metadata, subscription: 'sub_fixture', customer: 'cus_fixture',
};
const invoice = {
  id: 'in_fixture', object: 'invoice', amount_paid: 12345, currency: 'bdt',
  metadata: {}, parent: { subscription_details: { subscription: 'sub_fixture' } },
};
const price = {
  id: 'price_fixture', object: 'price', active: true, currency: 'bdt',
  unit_amount: 12345, product: 'prod_fixture', recurring: { interval: 'month', interval_count: 1 },
};
const replies = new Map([
  ['POST /v1/checkout/sessions', checkout],
  ['GET /v1/checkout/sessions/cs_test_fixture', checkout],
  ['GET /v1/subscriptions/sub_fixture', subscription],
  ['POST /v1/billing_portal/sessions', { id: 'bps_fixture', object: 'billing_portal.session', url: 'https://example.invalid/portal' }],
  ['POST /v1/products', { id: 'prod_fixture', object: 'product' }],
  ['POST /v1/prices', price],
  ['GET /v1/prices/price_fixture', price],
]);
const requests = [];
const unexpected = [];
const checkoutKeys = [];
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = new URLSearchParams(Buffer.concat(chunks).toString());
    const fields = (params) => [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
    const key = req.method + ' ' + url.pathname;
    requests.push({ method: req.method, path: url.pathname, query: fields(url.searchParams), body: fields(body) });
    assert.equal(req.headers['stripe-version'], expectedVersion);
    if (key === 'POST /v1/checkout/sessions') checkoutKeys.push(req.headers['idempotency-key']);
    assert.ok(!body.has('payment_method_types') && ![...body.keys()].some((k) => k.startsWith('payment_method_types[')));
    const reply = replies.get(key);
    assert.ok(reply, 'Unexpected Stripe request: ' + key);
    res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_fixture' });
    res.end(JSON.stringify(reply));
  } catch (error) {
    unexpected.push(String(error));
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { message: String(error), type: 'invalid_request_error' } }));
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const client = new Stripe('sk_test_offline_fixture', {
    host: '127.0.0.1', port: server.address().port, protocol: 'http',
    maxNetworkRetries: 0, timeout: 3000, typescript: true,
  });
  const stripeClientService = { requireConfigured: () => client };
  const provider = new StripeSubscriptionProvider(stripeClientService, { FRONTEND_URL: 'https://example.invalid/' });
  const createInput = { shopId: 'shop_fixture', planId: 'plan_fixture', stripePriceId: 'price_fixture' };
  const newCustomerCheckout = await provider.createSubscriptionCheckoutSession({ ...createInput, customerEmail: 'buyer@example.invalid' });
  const existingCustomerCheckout = await provider.createSubscriptionCheckoutSession({ ...createInput, stripeCustomerId: 'cus_fixture', customerEmail: 'ignored@example.invalid' });
  assert.deepEqual(newCustomerCheckout, { url: checkout.url, sessionId: checkout.id });
  assert.deepEqual(existingCustomerCheckout, newCustomerCheckout);
  assert.equal((await provider.retrieveCheckoutSession(checkout.id)).subscription, subscription.id);
  const retrievedSubscription = await provider.retrieveSubscription(subscription.id);
  const bounds = getSubscriptionPeriodBounds(retrievedSubscription);
  assert.deepEqual(bounds, { periodStart: 1796083200, periodEnd: 1798761600 });
  assert.deepEqual(await provider.createBillingPortalSession('cus_fixture'), { url: 'https://example.invalid/portal' });
  assert.equal(resolveInvoiceSubscriptionId(invoice), subscription.id);
  assert.equal(resolveInvoiceSubscriptionId({ ...invoice, parent: null, subscription: subscription.id }), subscription.id);
  assert.equal(stripeInvoiceAmountBdt(invoice), '123.45');

  const context = new StripeSubscriptionWebhookContextService(stripeClientService);
  const secret = 'whsec_offline_fixture';
  const now = Math.floor(Date.now() / 1000);
  const sign = (payload, timestamp) => 't=' + timestamp + ',v1=' +
    createHmac('sha256', secret).update(String(timestamp) + '.').update(payload).digest('hex');
  const mapped = [];
  for (const version of ['2026-07-29.dahlia', '2026-11-18.endive']) {
    for (const [type, object] of [
      ['checkout.session.completed', checkout],
      ['invoice.paid', invoice],
      ['customer.subscription.updated', subscription],
      ['customer.subscription.deleted', subscription],
    ]) {
      const payload = Buffer.from(JSON.stringify({
        id: 'evt_fixture', object: 'event', api_version: version, type, data: { object },
      }));
      const signature = sign(payload, now);
      const event = constructStripeWebhookEvent(payload, signature, secret);
      assert.equal(event.api_version, version);
      assert.equal(await context.resolveShopId(event), metadata.shopId);
      assert.throws(() => constructStripeWebhookEvent(payload, sign(payload, now - 600), secret));
      assert.throws(() => constructStripeWebhookEvent(Buffer.concat([payload, Buffer.from(' ')]), signature, secret));
      mapped.push({ version, type, shopId: await context.resolveShopId(event), planId: context.resolvePlanIdFromEvent(event) });
    }
  }

  const checkoutRequests = requests.filter((r) => r.path === '/v1/checkout/sessions');
  assert.equal(checkoutRequests.length, 2);
  const newBody = new Map(checkoutRequests[0].body), oldBody = new Map(checkoutRequests[1].body);
  assert.equal(newBody.get('customer_email'), 'buyer@example.invalid');
  assert.equal(oldBody.get('customer'), 'cus_fixture');
  assert.ok(!oldBody.has('customer_email'));
  for (const body of [newBody, oldBody]) {
    assert.equal(body.get('mode'), 'subscription');
    assert.equal(body.get('line_items[0][price]'), 'price_fixture');
    assert.equal(body.get('line_items[0][quantity]'), '1');
    assert.equal(body.get('metadata[domain]'), 'subscription');
    assert.equal(body.get('subscription_data[metadata][shopId]'), 'shop_fixture');
    assert.equal(body.get('subscription_data[metadata][planId]'), 'plan_fixture');
  }

  // Use the actual plan sync command with an in-memory repository.
  const time = new Date('2026-12-01T00:00:00Z');
  let plan = {
    id: 'plan_fixture', name: 'Fixture', description: null, priceBdt: '123.45',
    interval: 'MONTH', isActive: true, stripeProductId: null, stripePriceId: null,
    previousStripePriceIds: [], createdAt: time, updatedAt: time,
  };
  const repository = {
    findById: async () => plan,
    update: async (_id, changes) => (plan = { ...plan, ...changes }),
    appendPreviousStripePriceId: async () => { throw Error('Unexpected price replacement'); },
  };
  const sync = new SyncPlanToStripeCommand(repository, stripeClientService, { transaction: async (callback) => callback({}) });
  await sync.execute(plan.id);
  assert.equal(plan.stripeProductId, 'prod_fixture');
  assert.equal(plan.stripePriceId, 'price_fixture');
  await sync.execute(plan.id);
  assert.equal(requests.filter((r) => r.path === '/v1/prices' && r.method === 'POST').length, 1);
  const priceBody = new Map(requests.find((r) => r.path === '/v1/prices' && r.method === 'POST').body);
  assert.equal(priceBody.get('currency'), 'bdt');
  assert.equal(priceBody.get('unit_amount'), '12345');
  assert.equal(priceBody.get('recurring[interval]'), 'month');
  assert.deepEqual(unexpected, []);
  const contract = { requests, mapped, bounds, newCustomerCheckout };
  if (mode === 'capture') writeFileSync(fixturePath, JSON.stringify(contract, null, 2) + '\n');
  else assert.deepEqual(contract, JSON.parse(readFileSync(fixturePath, 'utf8')), 'Stripe request or mapping behavior changed');
  // Keep the historical SDK snapshot intact and assert the new retry wire
  // contract separately. No provider request escapes the loopback server.
  const retryInput = { ...createInput, checkoutAttemptId: 'attempt_fixture' };
  await provider.createSubscriptionCheckoutSession(retryInput);
  await provider.createSubscriptionCheckoutSession(retryInput);
  assert.deepEqual(checkoutKeys.slice(-2), [
    'subscription-checkout-attempt_fixture', 'subscription-checkout-attempt_fixture',
  ]);
  for (const request of requests.slice(-2)) {
    const body = new Map(request.body);
    assert.equal(body.get('metadata[checkoutAttemptId]'), 'attempt_fixture');
    assert.equal(body.get('subscription_data[metadata][checkoutAttemptId]'), 'attempt_fixture');
  }
  assert.deepEqual(unexpected, []);
  console.log('Stripe ' + expectedVersion + ': ' + requests.length + ' loopback requests and ' + mapped.length + ' signed webhook mappings verified.');
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
