import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdtemp, unlink, rmdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { createWebhookTest } from '../generated/test-export.mjs';

// Local fixture verifier follows the Standard Webhooks v1 HMAC format.
function accepts(body, { id, timestamp, signature }, key, now) {
  if (Math.abs(now - Number(timestamp)) > 300) return false;
  const digest = createHmac('sha256', key).update(id + '.' + timestamp + '.').update(body).digest();
  return signature.split(' ').some(entry => {
    if (!entry.startsWith('v1,')) return false;
    const supplied = Buffer.from(entry.slice(3), 'base64');
    return supplied.length === digest.length && timingSafeEqual(supplied, digest);
  });
}

test('the Standard Webhooks export signs the original bytes with a fresh timestamp', async () => {
  const key = Buffer.from('standard-webhooks-synthetic-test-key');
  const body = '{ "type": "example.created", "data": { "id": "test_001" } }';
  const dir = await mkdtemp(join(tmpdir(), 'hookmetry-standard-webhooks-'));
  const fixture = join(dir, 'webhook.test.cjs');
  await writeFile(fixture, createWebhookTest({ body, signing: 'standard-webhooks', expectedStatus: 204 }));

  let captured;
  const server = createServer(async (request, reply) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    captured = {
      body: Buffer.concat(chunks),
      id: request.headers['webhook-id'],
      timestamp: request.headers['webhook-timestamp'],
      signature: request.headers['webhook-signature'],
    };
    const now = Math.floor(Date.now() / 1000);
    reply.writeHead(accepts(captured.body, captured, key, now) ? 204 : 400).end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const env = {
      ...process.env,
      HOOKMETRY_TEST_URL: 'http://127.0.0.1:' + server.address().port,
      HOOKMETRY_STANDARD_WEBHOOKS_TEST_SECRET: 'whsec_' + key.toString('base64'),
    };
    delete env.NODE_TEST_CONTEXT;
    await promisify(execFile)(process.execPath, ['--test', fixture], { env, windowsHide: true });
    assert.match(captured.id, /^msg_/);
    assert.equal(captured.body.toString(), body);
    assert.equal(accepts(Buffer.from(JSON.stringify(JSON.parse(body))), captured, key, Number(captured.timestamp)), false);
    assert.equal(accepts(captured.body, captured, key, Number(captured.timestamp) + 301), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await unlink(fixture);
    await rmdir(dir);
  }
});
