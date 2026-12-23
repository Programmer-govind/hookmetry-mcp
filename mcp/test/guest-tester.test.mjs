import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTemporaryTester } from '../guest-tester.mjs';

const origin = 'https://api.hookmetry.com';
const sessionId = 'a'.repeat(20);
const token = 'b'.repeat(32);
const expiresAt = '2026-12-02T10:20:00.000Z';
const session = { sessionId, token, expiresAt, limits: { maxRequests: 5 } };
const reply = data => Response.json({ success: true, data });

test('temporary capture opens on demand, reuses the session, and only reports request metadata', async () => {
  const calls = [];
  const receivedAt = '2026-12-02T10:01:00.000Z';
  const tester = createTemporaryTester({
    now: () => Date.parse('2026-12-02T10:00:00.000Z'),
    fetchRequest: async (url, options) => {
      calls.push({ url, options });
      if (options.method === 'POST') {
        return reply({ ...session, endpointUrl: 'https://other.invalid/' });
      }
      return reply({
        requests: [{
          id: 'c'.repeat(14),
          receivedAt,
          method: 'POST',
          sizeBytes: 42,
          headers: {
            'x-razorpay-signature': 'raw-signature',
            'content-type': 'application/json; charset=utf-8',
            authorization: 'raw-authorization',
            'webhook-id': 'incomplete-family',
          },
          payload: { private: 'raw-payload' },
        }],
      });
    },
  });

  await assert.rejects(tester.listRequests(), /no active temporary session/);
  assert.equal(calls.length, 0);
  const [first, second] = await Promise.all([tester.createEndpoint(), tester.createEndpoint()]);
  assert.deepEqual(first, second);
  assert.deepEqual(await tester.createEndpoint(), first);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, origin + '/api/public/webhook-tester/session');
  assert.deepEqual(calls[0].options.headers, { 'x-hookmetry-client': 'mcp' });
  assert.equal(first.endpointUrl, origin + '/w/test/' + token);
  assert.equal(first.expiresAt, expiresAt);
  assert.equal(first.maxRequests, 5);
  assert.match(first.instructions, /Anyone with this private URL/);
  assert.equal(Object.hasOwn(first, 'sessionId'), false);

  const history = await tester.listRequests();
  assert.equal(calls[1].url, origin + '/api/public/webhook-tester/session/' + sessionId + '/requests');
  assert.deepEqual(calls[1].options.headers, { 'x-webhook-tester-token': token });
  assert.equal(calls[1].options.redirect, 'error');
  assert.deepEqual(history.requests, [{
    id: 'c'.repeat(14),
    receivedAt,
    method: 'POST',
    sizeBytes: 42,
    declaredBodyType: 'json',
    signatureHeaderFamilies: ['razorpay'],
  }]);
  assert.doesNotMatch(JSON.stringify(history), /raw-|aaaaaaaaaaaaaaaaaaaa|bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/);
});

test('temporary capture handles server expiration, local expiration, and a failed provision retry', async () => {
  let time = Date.parse('2026-12-02T10:00:00.000Z');
  let provisions = 0;
  const tester = createTemporaryTester({
    now: () => time,
    fetchRequest: async (_url, options) => {
      if (options.method !== 'POST') return new Response(null, { status: 404 });
      provisions++;
      if (provisions === 2) throw new Error('private network details');
      return reply({
        ...session,
        expiresAt: new Date(time + 60_000).toISOString(),
      });
    },
  });

  await tester.createEndpoint();
  await assert.rejects(tester.listRequests(), /session expired/);
  await assert.rejects(tester.createEndpoint(), { message: 'The Hookmetry temporary tester is unavailable.' });
  await tester.createEndpoint();
  time += 60_000;
  await assert.rejects(tester.listRequests(), /no active temporary session/);
  await tester.createEndpoint();
  assert.equal(provisions, 4);
});
