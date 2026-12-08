// Exercise real installed SDKs using synthetic data only. No external network requests.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { verifyOidcStatusContract } from './verify-oidc-status-contract.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
require('tsconfig-paths').register({
  baseUrl: resolve('dist'),
  paths: { '@/*': ['*'], '@/libs/*': ['libs/*'], '@/modules/*': ['modules/*'] },
});
const bcrypt = require('bcrypt');
const { SignJWT, jwtVerify } = await import('jose');
const nodemailer = require('nodemailer');
const { createStripeClient, constructStripeWebhookEvent } = require('../dist/libs/gateways/stripe/stripe-sdk');
const { buildCloudinaryUploadOptions } = require('../dist/libs/modules/cloudinary/cloudinary-upload.options');
const { v2: cloudinary } = require('cloudinary');

const [mode, fixturePath] = process.argv.slice(2);
assert.ok(['capture', 'verify'].includes(mode));
assert.ok(fixturePath);
const password = 'offline-compatibility-fixture';
const stripe = createStripeClient('sk_test_offline_fixture');
// Compare the actual default API version, not merely the package version.
// A changed default requires an explicit API compatibility decision.
const stripeApiVersion = stripe.getApiField('version');
assert.equal(stripe.getApiField('timeout'), 15_000);
assert.equal(stripe.getApiField('maxNetworkRetries'), 1);
assert.equal(typeof stripeApiVersion, 'string');
assert.equal(stripeApiVersion, '2026-11-18.endive', 'Preserve the reviewed Stripe API version');
const fixture = mode === 'capture'
  ? { bcryptHash: await bcrypt.hash(password, 4), stripeApiVersion }
  : JSON.parse(readFileSync(fixturePath, 'utf8'));
assert.equal(await bcrypt.compare(password, fixture.bcryptHash), true);
assert.equal(await bcrypt.compare('wrong-password', fixture.bcryptHash), false);

const jwtKey = randomBytes(32);
const token = await new SignJWT({ sub: 'offline-user', purpose: 'fixture' })
  .setProtectedHeader({ alg: 'HS256' })
  .setIssuer('offline-issuer')
  .setAudience('offline-audience')
  .setExpirationTime('5m')
  .sign(jwtKey);
const verified = await jwtVerify(token, jwtKey, {
  algorithms: ['HS256'], issuer: 'offline-issuer', audience: 'offline-audience',
});
assert.equal(verified.payload.sub, 'offline-user');
await assert.rejects(jwtVerify(token, randomBytes(32), { algorithms: ['HS256'] }));

const secret = 'whsec_offline_fixture';
const body = Buffer.from(JSON.stringify({
  id: 'evt_offline_fixture', object: 'event', type: 'checkout.session.completed',
  data: { object: { id: 'cs_test_fixture', object: 'checkout.session' } },
}));
const time = Math.floor(Date.now() / 1000);
const signature = 't=' + time + ',v1=' + createHmac('sha256', secret)
  .update(String(time) + '.').update(body).digest('hex');
const event = constructStripeWebhookEvent(body, signature, secret);
assert.equal(event.type, 'checkout.session.completed');
assert.equal(event.id, 'evt_offline_fixture');
assert.throws(() => constructStripeWebhookEvent(
  Buffer.concat([body, Buffer.from(' ')]), signature, secret,
));

assert.deepEqual(buildCloudinaryUploadOptions('image/jpeg', 'fixture'), {
  folder: 'fixture', transformation: [{ width: 2048, height: 2048, crop: 'limit' }],
  quality: 'auto:good', flags: 'strip_profile',
});
assert.deepEqual(buildCloudinaryUploadOptions('image/gif', 'fixture'), {
  folder: 'fixture', flags: 'strip_profile',
});
assert.equal(typeof cloudinary.uploader.upload_stream, 'function');
assert.equal(typeof cloudinary.uploader.destroy, 'function');

const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
try {
  const info = await transport.sendMail({
    from: '"Fixture" <sender@example.invalid>',
    to: 'receiver@example.invalid',
    subject: 'Offline fixture',
    text: 'Plain fixture',
    html: '<p>HTML fixture</p>',
  });
  assert.ok(Buffer.isBuffer(info.message));
  assert.match(info.message.toString(), /Subject: Offline fixture/);
  assert.match(info.message.toString(), /Plain fixture/);
  assert.match(info.message.toString(), /HTML fixture/);
} finally {
  transport.close();
}

console.log('Stripe SDK API version: ' + stripeApiVersion);
assert.equal(stripeApiVersion, fixture.stripeApiVersion, 'Stripe default API version changed; review before accepting SDK upgrade');
if (mode === 'capture') writeFileSync(fixturePath, JSON.stringify(fixture) + '\n');
await verifyOidcStatusContract();
console.log('Offline integration checks passed (bcrypt, JWT, Stripe webhook, Cloudinary, email).');
