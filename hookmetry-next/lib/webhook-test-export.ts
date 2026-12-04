type WebhookSigning = 'none' | 'stripe' | 'razorpay' | 'standard-webhooks';

type TestOptions = {
  body: string;
  signing: WebhookSigning;
  expectedStatus: number;
  responseField?: string;
  responseValue?: string;
};

const runner = `
const assert = require('node:assert/strict');
const { createHmac, randomUUID } = require('node:crypto');
const { test } = require('node:test');

test('webhook handler meets the saved expectation', async () => {
  const address = process.env.HOOKMETRY_TEST_URL;
  assert.ok(address, 'Set HOOKMETRY_TEST_URL to the webhook handler running on this machine.');

  const url = new URL(address);
  assert.ok(
    ['http:', 'https:'].includes(url.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
    !url.username && !url.password,
    'Use a loopback HTTP or HTTPS test handler.'
  );

  const headers = { 'content-type': 'application/json' };
  if (fixture.signing === 'stripe') {
    const secret = process.env.HOOKMETRY_STRIPE_TEST_SECRET;
    assert.ok(secret, 'Set HOOKMETRY_STRIPE_TEST_SECRET to the signing secret configured on the test handler.');
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', secret)
      .update(String(timestamp) + '.' + fixture.body, 'utf8')
      .digest('hex');
    headers['stripe-signature'] = 't=' + timestamp + ',v1=' + signature;
  } else if (fixture.signing === 'razorpay') {
    const secret = process.env.HOOKMETRY_RAZORPAY_TEST_SECRET;
    assert.ok(secret, 'Set HOOKMETRY_RAZORPAY_TEST_SECRET to the signing secret configured on the test handler.');
    headers['x-razorpay-signature'] = createHmac('sha256', secret).update(fixture.body, 'utf8').digest('hex');
  }

  if (fixture.signing === 'standard-webhooks') {
    const secret = process.env.HOOKMETRY_STANDARD_WEBHOOKS_TEST_SECRET;
    assert.ok(secret?.startsWith('whsec_'), 'Set HOOKMETRY_STANDARD_WEBHOOKS_TEST_SECRET to the whsec_ secret configured on the local test handler.');
    const encoded = secret.slice(6);
    const key = Buffer.from(encoded, 'base64');
    assert.ok(key.length && key.toString('base64') === encoded, 'Use a whsec_ secret with a valid base64 key.');
    const id = 'msg_' + randomUUID();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', key)
      .update(id + '.' + timestamp + '.' + fixture.body, 'utf8')
      .digest('base64');
    headers['webhook-id'] = id;
    headers['webhook-timestamp'] = timestamp;
    headers['webhook-signature'] = 'v1,' + signature;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: fixture.body,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(response.status, fixture.expectedStatus, 'Unexpected webhook response status.');
  if (fixture.expectedField) {
    const result = await response.json();
    assert.ok(
      result && typeof result === 'object' && Object.hasOwn(result, fixture.expectedField.name),
      'Response JSON is missing the expected field.'
    );
    assert.deepEqual(result[fixture.expectedField.name], fixture.expectedField.value);
  }
});
`;

export function sampleWebhookBody(signing: WebhookSigning) {
  const event = signing === 'stripe'
    ? {
        id: 'evt_hookmetry_test',
        object: 'event',
        type: 'payment_intent.succeeded',
        livemode: false,
        data: { object: { id: 'pi_hookmetry_test', object: 'payment_intent', status: 'succeeded' } },
      }
    : signing === 'razorpay'
      ? { entity: 'event', event: 'payment.captured', payload: { payment: { entity: { id: 'pay_demo', status: 'captured' } } } }
      : { type: 'example.created', data: { id: 'test_001' } };

  return JSON.stringify(event, null, 2);
}

export function createWebhookTest(options: TestOptions) {
  if (!['none', 'stripe', 'razorpay', 'standard-webhooks'].includes(options.signing)) {
    throw new Error('Select unsigned JSON, Stripe, Razorpay, or Standard Webhooks signing.');
  }
  if (new TextEncoder().encode(options.body).length > 256 * 1024) {
    throw new Error('Use a JSON fixture of 256 KB or less.');
  }

  try {
    JSON.parse(options.body);
  } catch {
    throw new Error('The request body must be valid JSON.');
  }
  if (!Number.isInteger(options.expectedStatus) || options.expectedStatus < 200 || options.expectedStatus > 599) {
    throw new Error('Enter an HTTP status from 200 to 599.');
  }

  const field = options.responseField?.trim();
  const value = options.responseValue?.trim();
  let expectedField: { name: string; value: unknown } | undefined;
  if (field || value) {
    if (!field || !value) throw new Error('Enter both a response field and a JSON value, or clear both fields.');

    try {
      expectedField = { name: field, value: JSON.parse(value) };
    } catch {
      throw new Error('Enter a valid JSON value, such as true, 42, or "accepted".');
    }
  }

  const fixture = {
    body: options.body,
    signing: options.signing,
    expectedStatus: options.expectedStatus,
    expectedField,
  };

  // Parse serialized data at runtime so even object keys such as __proto__
  // and JSON strings containing source punctuation retain their JSON semantics.
  return "'use strict';\nconst fixture = JSON.parse(" + JSON.stringify(JSON.stringify(fixture)) + ");\n" + runner;
}
