import { z } from 'zod';

const apiBase = 'https://api.hookmetry.com/api/mcp';
const unavailable = 'Hookmetry diagnostics are temporarily unavailable.';
const invalidResponse = 'Hookmetry returned an unexpected diagnostic response. Retry or open the capture in Hookmetry.';

// Only these fields from a live capture may reach the editor. Zod strips extra
// fields at each level, including fields added by a newer API.
const failure = z.object({
  id: z.guid(),
  receivedAt: z.iso.datetime({ offset: true }),
  provider: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
  issue: z.enum(['workflow_reported_failure', 'signature_validation', 'destination_delivery', 'none_recorded']),
  errorCode: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/).nullable(),
  destinationStatus: z.int().min(100).max(599).nullable(),
});

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/);
const diagnosis = z.object({
  failure,
  n8nExecution: z.object({
    workflowId: identifier,
    executionId: identifier.nullable(),
    lastNodeExecuted: z.string().max(160).regex(/^[^\u0000-\u001f\u007f-\u009f]*$/).nullable(),
  }).optional(),
  steps: z.array(z.object({
    name: z.enum([
      'Raw Body Captured', 'Provider Detection', 'Signature Extraction', 'Key Preparation',
      'Signed Payload Construction', 'HMAC Computation', 'Timestamp Validation',
      'Signature Comparison', 'Signature Validation', 'Engine Error',
    ]),
    status: z.enum(['pass', 'fail', 'warning', 'skip', 'info', 'error']),
  })).max(12),
});

export function createDiagnosticsClient({ token, fetchRequest = fetch }) {
  async function read(path, schema) {
    if (!token) throw new Error('Set HOOKMETRY_MCP_TOKEN to an endpoint credential, or launch with --demo.');
    let response;
    try {
      response = await fetchRequest(apiBase + path, {
        headers: { authorization: 'Bearer ' + token },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new Error(unavailable);
    }
    if (response.status === 401) throw new Error('The endpoint credential expired or was revoked. Generate a new one in Hookmetry.');
    if (response.status === 404) throw new Error('No capture was found for this ID in the selected endpoint.');
    if (!response.ok) throw new Error(unavailable);

    const body = await response.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new Error(invalidResponse);
    return parsed.data;
  }

  return {
    listFailures(limit) {
      return read('/failures?limit=' + limit, z.object({ failures: z.array(failure).max(limit) }));
    },
    async diagnoseFailure(id) {
      const report = await read('/failures/' + id, diagnosis);
      if (report.failure.id.toLowerCase() !== id.toLowerCase()) throw new Error(invalidResponse);
      return report;
    },
  };
}
