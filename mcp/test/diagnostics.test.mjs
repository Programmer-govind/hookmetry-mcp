import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDiagnosticsClient } from '../diagnostics.mjs';

const failure = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  receivedAt: '2026-12-01T12:00:00.000Z',
  provider: 'n8n',
  issue: 'workflow_reported_failure',
  errorCode: null,
  destinationStatus: null,
};

function clientFor(response) {
  return createDiagnosticsClient({ token: 'fixture', fetchRequest: async () => response });
}

test('live failures contain only public fields and preserve reports without an execution ID', async () => {
  const summary = { ...failure, payload: 'private' };
  const list = clientFor(Response.json({ failures: [summary], headers: 'private' }));
  assert.deepEqual(await list.listFailures(1), { failures: [failure] });

  const execution = { workflowId: 'orders', executionId: null, lastNodeExecuted: null };
  const step = { name: 'Signature Validation', status: 'skip' };
  const details = clientFor(Response.json({
    failure: summary,
    steps: [{ ...step, detail: 'private' }],
    n8nExecution: { ...execution, stack: 'private' },
    source: 'untrusted',
    mode: 'untrusted',
  }));
  assert.deepEqual(await details.diagnoseFailure(failure.id), {
    failure, steps: [step], n8nExecution: execution,
  });
});

test('unexpected responses and mismatched captures return a consistent, private error', async () => {
  const invalid = { message: 'Hookmetry returned an unexpected diagnostic response. Retry or open the capture in Hookmetry.' };
  await assert.rejects(clientFor(new Response('private')).listFailures(5), invalid);
  await assert.rejects(clientFor(Response.json({ failures: [failure, failure] })).listFailures(1), invalid);
  const other = { ...failure, id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' };
  for (const report of [
    { failure: other, steps: [] },
    { failure, steps: [{ name: 'Signature Comparison', status: 'private' }] },
    { failure, steps: [], n8nExecution: { workflowId: 'orders' } },
  ]) {
    await assert.rejects(clientFor(Response.json(report)).diagnoseFailure(failure.id), invalid);
  }
});

test('live diagnostics retain actionable credential and capture errors', async () => {
  await assert.rejects(clientFor(new Response(null, { status: 401 })).listFailures(5), /expired or was revoked/);
  await assert.rejects(clientFor(new Response(null, { status: 404 })).diagnoseFailure(failure.id), /No capture/);
});
