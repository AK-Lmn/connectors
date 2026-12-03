// Host (host.flisk.si): the user's fleet pod hosts at their own hosting providers. The API is per user: it takes the user's own
// host key ("Authorization: Bearer host_..."), which the user makes at host.flisk.si/console and which the vault holds for them,
// so this is a user-key connector (ADR 0002), not a platform one. Routes: GET /v1/providers, GET|POST /v1/hosts, GET|DELETE /v1/hosts/{id}.
// host_start is spend (the provider may bill) and host_stop is write: the gateway parks both for a person's approval.
// host_get returns the host's credential, so it is returnsSecret: the gateway never exposes it; it exists for internal callers.
// Every other answer has key, token, secret, password and credential fields removed (host_start's answer carries the new host's token).
// The fetch is the gateway's, so tests stub it. Redirects are refused. Upstream error text is not passed on.

import { readCappedText } from '../http.js';

const DEFAULT_URL = 'https://host.flisk.si';
const TIMEOUT_MS = 30_000; // starting a host waits for the provider to create it
const MAX_BODY = 200_000;
const PROVIDER = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const SECRET_NAME = /key|token|secret|password|credential/i;
const UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2028\u2029\u2060\u2066-\u2069\ufeff]/g;

export const ROUTES = {
  providers_list: ['GET', '/v1/providers'],
  hosts_list: ['GET', '/v1/hosts'],
  host_start: ['POST', '/v1/hosts'],
  host_get: ['GET', '/v1/hosts/{id}'],
  host_stop: ['DELETE', '/v1/hosts/{id}'],
};

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

// HOST_URL is an https override for staging only.
function base(env) {
  const v = env && typeof env.HOST_URL === 'string' ? env.HOST_URL : '';
  return /^https:\/\/[^\s]+$/.test(v) ? v.replace(/\/+$/, '') : DEFAULT_URL;
}

function provider(v) {
  if (typeof v !== 'string' || !PROVIDER.test(v)) throw bad('provider must be a provider id from providers_list, for example "render"');
  return v;
}

// A host id as host.flisk.si gives it. Encoded in the path; "." and ".." are refused so a dot segment cannot change the route.
function hostId(v) {
  if (typeof v !== 'string' || !/^[^\s/?#]{1,200}$/.test(v) || v === '.' || v === '..' || LONE_SURROGATE.test(v)) {
    throw bad('id must be a host id from hosts_list or host_start');
  }
  return v;
}

export function approvalSummary(action, args) {
  const input = args && typeof args === 'object' ? args : {};
  if (action === 'host_start') return `Start a host at ${provider(input.provider)} (the provider may bill you for it)`;
  if (action === 'host_stop') return `Stop host ${hostId(input.id)}`;
  return null;
}

// Removes secret-named fields at any depth, and cleans string values (they are upstream text a model reads).
export function withoutSecrets(value, depth = 0) {
  if (depth > 8) return null;
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => withoutSecrets(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (!SECRET_NAME.test(k)) out[k] = withoutSecrets(v, depth + 1);
    return out;
  }
  if (typeof value === 'string') return Array.from(value.replace(UNSAFE_TEXT, ' ')).slice(0, 500).join('');
  return value;
}

async function host(ctx, method, path, body) {
  if (typeof ctx.token !== 'string' || !ctx.token) throw fail(401, 'no host key: connect host first');
  let res;
  try {
    res = await ctx.fetch(`${base(ctx.env)}${path}`, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { authorization: `Bearer ${ctx.token}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw fail(504, 'host.flisk.si did not answer in time');
    throw fail(502, 'host.flisk.si could not be reached');
  }
  // A 401 means the stored host key was revoked: the gateway marks the connection as needing a reconnect.
  if (res.status === 401) throw fail(401, 'host.flisk.si refused the host key');
  if (res.status === 429) throw fail(429, 'host.flisk.si rate limit', { retryAfter: res.headers.get('retry-after') || '' });
  if (res.status === 404) throw fail(404, 'host.flisk.si has no such host');
  if (res.status === 400) throw bad('host.flisk.si refused the request (is the provider connected on the Hosts page?)');
  if (res.status >= 300 && res.status < 400) throw fail(502, 'host.flisk.si answered with a redirect');
  if (!res.ok) throw fail(502, 'host.flisk.si answered with an error');
  const text = await readCappedText(res, MAX_BODY);
  if (text === null) throw fail(502, 'host.flisk.si answer too large');
  try {
    return JSON.parse(text);
  } catch {
    throw fail(502, 'host.flisk.si answer is not JSON');
  }
}

export async function call({ action, args, env, fetch: fetchImpl, token }) {
  const input = args && typeof args === 'object' ? args : {};
  const ctx = { env: env || {}, fetch: fetchImpl, token };
  if (action === 'providers_list') return withoutSecrets(await host(ctx, 'GET', '/v1/providers'));
  if (action === 'hosts_list') return withoutSecrets(await host(ctx, 'GET', '/v1/hosts'));
  if (action === 'host_start') return withoutSecrets(await host(ctx, 'POST', '/v1/hosts', { provider: provider(input.provider) }));
  if (action === 'host_stop') return withoutSecrets(await host(ctx, 'DELETE', `/v1/hosts/${encodeURIComponent(hostId(input.id))}`));
  // returnsSecret: the gateway refuses this action for every caller (403); it is here for internal callers only.
  if (action === 'host_get') return host(ctx, 'GET', `/v1/hosts/${encodeURIComponent(hostId(input.id))}`);
  throw bad(`unknown host action: ${action}`);
}
