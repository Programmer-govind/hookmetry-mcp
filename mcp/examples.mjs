import { sampleWebhookBody } from './generated/test-export.mjs';

const base = 'https://hookmetry.com/docs/';
export const examples = {
  'demo-standard-webhooks': {
    failure: { id: 'demo-standard-webhooks', provider: 'standard_webhooks', issue: 'signature_validation', errorCode: 'SIGNATURE_MISMATCH' },
    steps: [{ name: 'Signature Comparison', status: 'fail' }],
    explanation: 'In this synthetic v1 case, the sender signed the webhook ID, timestamp, and original JSON bytes. The receiver re-serialized the JSON before checking the signature, which changed the signed bytes.',
    source: base + 'standard-webhooks',
  },
  'demo-razorpay': {
    failure: { id: 'demo-razorpay', provider: 'razorpay', issue: 'signature_validation', errorCode: 'SIGNATURE_MISMATCH' },
    steps: [{ name: 'Signature Comparison', status: 'fail' }],
    explanation: 'In this synthetic case the receiver verified re-serialized JSON. Razorpay signs the original request bytes with HMAC-SHA256.',
    source: base + 'razorpay-webhook-signature-mismatch',
  },
  'demo-n8n': {
    failure: { id: 'demo-n8n', provider: 'n8n', issue: 'workflow_reported_failure', errorCode: null },
    steps: [],
    explanation: 'This synthetic Error Trigger report has no execution ID. The trigger failed before an execution record was available, so the report stands alone.',
    source: base + 'async-event-debugging',
  },
  'demo-stripe': {
    failure: { id: 'demo-stripe', provider: 'stripe', issue: 'signature_validation', errorCode: 'TIMESTAMP_EXPIRED' },
    steps: [{ name: 'Timestamp Validation', status: 'fail' }],
    explanation: 'This synthetic capture has an expired timestamp. The regression test creates a fresh signature on each run.',
    source: base + 'stripe-webhook-failed',
  },
};

export function exampleFixture(profile) {
  if (profile === 'n8n') {
    return { signing: 'none', body: JSON.stringify({
      type: 'n8n.execution.failed',
      workflow: { id: 'workflow_demo', name: 'Invoice import' },
      error: { message: 'Trigger failed' },
    }) };
  }
  return { signing: profile, body: sampleWebhookBody(profile) };
}
