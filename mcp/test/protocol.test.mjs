import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdtemp, unlink, writeFile, rmdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import pkg from '../package.json' with { type: 'json' };
import manifest from '../../manifest.json' with { type: 'json' };

const entry = fileURLToPath(new URL('../server.mjs', import.meta.url));

test('MCP connects over stdio and returns real resource links for clearly synthetic demos', async () => {
  const client = new Client({ name: 'hookmetry-test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], env: { HOOKMETRY_MCP_TOKEN: '' } }));
  try {
    assert.equal(client.getServerVersion().version, pkg.version);
    assert.match(client.getInstructions(), /Cite the returned Hookmetry source link/);
    const tools = await client.listTools();
    assert.deepEqual(tools.tools.map(tool => tool.name), manifest.tools.map(tool => tool.name));
    assert.deepEqual(tools.tools.map(tool => tool.name), [
      'list_failures', 'diagnose_failure', 'export_regression_test',
      'create_test_endpoint', 'list_recent_test_requests',
    ]);
    const temporaryHistory = await client.callTool({ name: 'list_recent_test_requests', arguments: {} });
    assert.equal(temporaryHistory.isError, true);
    assert.match(temporaryHistory.content[0].text, /no active temporary session/);

    const list = await client.callTool({ name: 'list_failures', arguments: {} });
    const ids = list.structuredContent.failures.map(failure => failure.id);
    assert.deepEqual(ids, ['demo-standard-webhooks', 'demo-razorpay', 'demo-n8n', 'demo-stripe']);

    for (const id of ids) {
      const diagnostic = await client.callTool({ name: 'diagnose_failure', arguments: { id } });
      assert.equal(diagnostic.structuredContent.mode, 'synthetic_demo');
      assert.match(diagnostic.structuredContent.source, /^https:\/\/hookmetry\.com\/docs\//);
    }

    const generated = await client.callTool({
      name: 'export_regression_test', arguments: { profile: 'razorpay', expectedStatus: 204 },
    });
    assert.equal(generated.structuredContent.filename, 'razorpay-webhook.test.cjs');

    const directory = await mkdtemp(join(tmpdir(), 'hookmetry-mcp-test-'));
    const filename = join(directory, generated.structuredContent.filename);
    await writeFile(filename, generated.structuredContent.code);
    const secret = 'test-only-secret';
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const signature = createHmac('sha256', secret).update(body).digest('hex');
      const valid = req.headers['x-razorpay-signature'] === signature &&
        JSON.parse(body.toString('utf8')).event === 'payment.captured';
      res.writeHead(valid ? 204 : 400).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const env = {
        ...process.env,
        HOOKMETRY_TEST_URL: 'http://127.0.0.1:' + server.address().port,
        HOOKMETRY_RAZORPAY_TEST_SECRET: secret,
      };
      delete env.NODE_TEST_CONTEXT;
      const exitCode = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['--test', filename], { env, windowsHide: true });
        child.on('error', reject);
        child.on('close', resolve);
      });
      assert.equal(exitCode, 0);
    } finally {
      await new Promise(resolve => server.close(resolve));
      await unlink(filename);
      await rmdir(directory);
    }
  } finally {
    await client.close();
  }
});
