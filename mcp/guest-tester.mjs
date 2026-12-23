const apiOrigin = 'https://api.hookmetry.com';
const apiBase = apiOrigin + '/api/public/webhook-tester';
const source = 'https://hookmetry.com/webhook-tester';
const signatureHeaders = {
  stripe: ['stripe-signature'],
  razorpay: ['x-razorpay-signature'],
  github: ['x-hub-signature-256'],
  standard_webhooks: ['webhook-id', 'webhook-timestamp', 'webhook-signature'],
  svix: ['svix-id', 'svix-timestamp', 'svix-signature'],
};

const unavailable = 'The Hookmetry temporary tester is unavailable.';
const isoTimestamp = value => typeof value === 'string' && value.length === 24 &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));

function summarize(request) {
  const headers = request.headers || {};
  const type = typeof headers['content-type'] === 'string' ? headers['content-type'].split(';')[0].trim().toLowerCase() : '';
  return {
    id: typeof request.id === 'string' && /^[A-Za-z0-9_-]{14}$/.test(request.id) ? request.id : null,
    receivedAt: isoTimestamp(request.receivedAt) ? request.receivedAt : null,
    method: ['POST', 'PUT', 'PATCH', 'GET', 'HEAD', 'OPTIONS', 'DELETE'].includes(request.method) ? request.method : 'other',
    sizeBytes: Number.isSafeInteger(request.sizeBytes) && request.sizeBytes >= 0 ? request.sizeBytes : null,
    declaredBodyType: type === 'application/json' || type.endsWith('+json') ? 'json' : type === 'text/plain' ? 'text' : 'other',
    signatureHeaderFamilies: Object.entries(signatureHeaders)
      .filter(([, names]) => names.every(name => Object.hasOwn(headers, name)))
      .map(([family]) => family),
  };
}

export function createTemporaryTester({ fetchRequest = fetch, now = Date.now } = {}) {
  let session;
  let opening;

  async function request(path, options) {
    let response;
    try {
      response = await fetchRequest(apiBase + path, {
        ...options, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new Error(unavailable);
    }
    if (response.status === 429) throw new Error('Hookmetry temporarily rate-limited this request. Try again shortly.');
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(unavailable);
    let reply;
    try {
      reply = await response.json();
    } catch {
      throw new Error(unavailable);
    }
    if (reply?.success !== true || !reply.data) throw new Error(unavailable);
    return reply.data;
  }

  const sessionActive = () => session && session.expires > now();

  function describe(active) {
    return {
      mode: 'temporary_capture',
      endpointUrl: apiOrigin + '/w/test/' + active.token,
      expiresAt: active.expiresAt,
      maxRequests: active.maxRequests,
      source,
      instructions: 'Anyone with this private URL can send test events until it expires. Keep it out of source control and public posts. Send a sandbox webhook, then ask Hookmetry to list recent test requests.',
    };
  }

  async function provision() {
    const data = await request('/session', {
      method: 'POST',
      headers: { 'x-hookmetry-client': 'mcp' },
    });
    const expires = isoTimestamp(data?.expiresAt) ? Date.parse(data.expiresAt) : NaN;
    if (typeof data?.sessionId !== 'string' || !/^[A-Za-z0-9_-]{20}$/.test(data.sessionId) ||
        typeof data.token !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(data.token) ||
        !Number.isFinite(expires) || expires <= now()) {
      throw new Error('Hookmetry did not return a usable temporary session.');
    }

    session = {
      id: data.sessionId,
      token: data.token,
      expiresAt: data.expiresAt,
      expires,
      maxRequests: Number.isSafeInteger(data.limits?.maxRequests) && data.limits.maxRequests > 0 ? data.limits.maxRequests : null,
    };
    return session;
  }

  return {
    async createEndpoint() {
      if (sessionActive()) return describe(session);
      opening ??= provision().finally(() => { opening = undefined; });
      return describe(await opening);
    },

    async listRequests() {
      if (!sessionActive()) throw new Error('There is no active temporary session. Ask Hookmetry to create a test endpoint first.');
      const active = session;
      const data = await request('/session/' + active.id + '/requests', {
        headers: { 'x-webhook-tester-token': active.token },
      });
      if (data === null) {
        if (session === active) session = undefined;
        throw new Error('This temporary capture session expired. Ask Hookmetry to create a new test endpoint.');
      }
      if (!Array.isArray(data.requests)) {
        throw new Error(unavailable);
      }
      return {
        mode: 'temporary_capture',
        expiresAt: active.expiresAt,
        source,
        requests: data.requests.slice(0, 10)
          .filter(entry => entry && typeof entry === 'object')
          .map(summarize),
      };
    },
  };
}
