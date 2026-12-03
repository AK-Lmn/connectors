// Google Maps Places API (New): places_search (POST /v1/places:searchText) and place_get (GET /v1/places/{id}).
// Both are spend: Google bills the key's owner per call, and the bill depends on the fields asked for (the field mask picks the
// pricing tier). So the gateway parks each call for a person's approval, the approval line names the fields, and only an allowlist
// of fields can be asked for. The key is the platform's GOOGLE_MAPS_KEY: it is sent only to places.googleapis.com, never returned.
// Without the key the connector is unavailable (503), so nobody is asked to approve a call that cannot run.
// The fetch is the gateway's, so tests stub it. Redirects are refused; the answer is capped, cleaned and clipped.

import { readCappedText } from '../http.js';

const BASE = 'https://places.googleapis.com/v1';
const TIMEOUT_MS = 10_000;
const MAX_BODY = 200_000;
const MAX_RESULTS = 10;

// Fields a caller may ask for, as Places field-mask names. Essentials and Pro fields only: no reviews, photos or Enterprise
// atmosphere fields, which cost more and carry third-party text. Default when the caller names none: DEFAULT_FIELDS.
export const ALLOWED_FIELDS = Object.freeze([
  'id', 'displayName', 'formattedAddress', 'shortFormattedAddress', 'location', 'googleMapsUri', 'types', 'primaryType',
  'businessStatus', 'rating', 'userRatingCount', 'websiteUri', 'nationalPhoneNumber', 'regularOpeningHours',
]);
export const DEFAULT_FIELDS = Object.freeze(['id', 'displayName', 'formattedAddress', 'location', 'googleMapsUri']);

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const UNSAFE_TEXT = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2028\u2029\u2060\u2066-\u2069\ufeff]/g;
const PLACE_ID = /^[A-Za-z0-9_-]{1,300}$/;

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const fail = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });
const clean = (v, max) => Array.from(String(v ?? '').replace(UNSAFE_TEXT, ' ')).slice(0, max).join('').trim();

// The connector is off until the platform key is set: the gateway answers 503 before parking or calling.
export function disabledReason(env) {
  return env && typeof env.GOOGLE_MAPS_KEY === 'string' && env.GOOGLE_MAPS_KEY !== '' ? null : 'Google Maps is not set up: GOOGLE_MAPS_KEY is missing';
}

// The field list from args.fieldMask (a comma-separated string or a list), checked against the allowlist.
export function fieldsOf(fieldMask) {
  if (fieldMask === undefined || fieldMask === null || fieldMask === '') return [...DEFAULT_FIELDS];
  const list = Array.isArray(fieldMask) ? fieldMask : typeof fieldMask === 'string' ? fieldMask.split(',') : null;
  if (!list) throw bad('fieldMask must be a list of field names or comma-separated text');
  const fields = [...new Set(list.map((f) => (typeof f === 'string' ? f.trim().replace(/^places\./, '') : '')))];
  if (fields.length === 0 || fields.length > ALLOWED_FIELDS.length) throw bad('fieldMask names no fields');
  const unknown = fields.filter((f) => !ALLOWED_FIELDS.includes(f));
  if (unknown.length) throw bad(`fieldMask may only name ${ALLOWED_FIELDS.join(', ')} (not ${unknown.slice(0, 3).join(', ')})`);
  return fields;
}

function query(args) {
  const q = typeof args.textQuery === 'string' ? args.textQuery.trim() : '';
  if (!q || Array.from(q).length > 200) throw bad('textQuery must be 1 to 200 characters');
  if (LONE_SURROGATE.test(q)) throw bad('textQuery is not valid text');
  return q;
}

function placeId(args) {
  const id = typeof args.id === 'string' ? args.id.trim() : '';
  if (!PLACE_ID.test(id)) throw bad('id must be a Google place id (letters, digits, - and _)');
  return id;
}

// The approval line: what is searched or read, and which fields Google will bill for.
export function approvalSummary(action, args) {
  const input = args && typeof args === 'object' ? args : {};
  if (action === 'places_search') {
    const q = query(input);
    const fields = fieldsOf(input.fieldMask);
    return `Search Google Maps for "${clean(q, 120)}" (fields: ${fields.join(', ')}). Google bills the platform's key for this call.`;
  }
  if (action === 'place_get') {
    const id = placeId(input);
    const fields = fieldsOf(input.fieldMask);
    return `Read Google Maps place ${id.slice(0, 60)} (fields: ${fields.join(', ')}). Google bills the platform's key for this call.`;
  }
  throw bad(`unknown google-maps action: ${action}`);
}

// One place, reduced to the asked fields, with upstream text cleaned and clipped. A map link is kept only when it is a Google https link.
function place(p, fields) {
  if (!p || typeof p !== 'object') return null;
  const out = {};
  for (const f of fields) {
    const v = p[f];
    if (v === undefined || v === null) continue;
    if (f === 'displayName') out.displayName = clean(v && typeof v === 'object' ? v.text : v, 200);
    else if (f === 'location') {
      const lat = Number(v.latitude);
      const lon = Number(v.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) out.location = { latitude: lat, longitude: lon };
    } else if (f === 'googleMapsUri' || f === 'websiteUri') {
      try {
        const u = new URL(String(v));
        const google = /(^|\.)google\.com$/.test(u.hostname) || u.hostname === 'maps.app.goo.gl';
        if (u.protocol === 'https:' && !u.username && !u.password && (f === 'websiteUri' || google)) out[f] = u.href.slice(0, 500);
      } catch {
        // not a URL: dropped
      }
    } else if (f === 'types') out.types = (Array.isArray(v) ? v : []).slice(0, 20).map((t) => clean(t, 60));
    else if (f === 'rating' || f === 'userRatingCount') {
      if (typeof v === 'number' && Number.isFinite(v)) out[f] = v;
    } else if (f === 'regularOpeningHours') {
      const days = Array.isArray(v.weekdayDescriptions) ? v.weekdayDescriptions : [];
      out.regularOpeningHours = { weekdayDescriptions: days.slice(0, 7).map((d) => clean(d, 120)) };
    } else out[f] = clean(v, 300);
  }
  return out;
}

async function google(ctx, url, init, fields, prefix) {
  const key = ctx.env.GOOGLE_MAPS_KEY;
  if (typeof key !== 'string' || !key) throw fail(503, 'Google Maps is not set up: GOOGLE_MAPS_KEY is missing');
  let res;
  try {
    res = await ctx.fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        ...(init.headers || {}),
        'x-goog-api-key': key,
        'x-goog-fieldmask': fields.map((f) => `${prefix}${f}`).join(','),
        accept: 'application/json',
      },
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw fail(504, 'Google Maps did not answer in time');
    throw fail(502, 'Google Maps could not be reached');
  }
  // Google's error text is not passed on (it is upstream text); the status picks a fixed phrase.
  if (res.status === 429) throw fail(429, 'Google Maps rate limit', { retryAfter: res.headers.get('retry-after') || '' });
  if (res.status === 404) throw fail(404, 'Google Maps has no such place');
  if (res.status === 400) throw bad('Google Maps refused the request');
  if (res.status === 401 || res.status === 403) throw fail(503, 'Google Maps refused the platform key');
  if (!res.ok) throw fail(502, 'Google Maps answered with an error');
  const text = await readCappedText(res, MAX_BODY);
  if (text === null) throw fail(502, 'Google Maps answer too large');
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
    return body;
  } catch {
    throw fail(502, 'Google Maps answer is not JSON');
  }
}

export async function call({ action, args, env, fetch: fetchImpl }) {
  const input = args && typeof args === 'object' ? args : {};
  const ctx = { env: env || {}, fetch: fetchImpl };
  if (action === 'places_search') {
    const q = query(input);
    const fields = fieldsOf(input.fieldMask);
    const body = await google(
      ctx,
      `${BASE}/places:searchText`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ textQuery: q, maxResultCount: MAX_RESULTS }) },
      fields,
      'places.',
    );
    const places = (Array.isArray(body.places) ? body.places : []).slice(0, MAX_RESULTS).map((p) => place(p, fields)).filter(Boolean);
    return { query: q, places };
  }
  if (action === 'place_get') {
    const id = placeId(input);
    const fields = fieldsOf(input.fieldMask);
    const body = await google(ctx, `${BASE}/places/${encodeURIComponent(id)}`, { method: 'GET' }, fields, '');
    return { place: place(body, fields) };
  }
  throw bad(`unknown google-maps action: ${action}`);
}
