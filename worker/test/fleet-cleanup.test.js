// The fleet_pods cron (ADR 0110, step 2). ADR 0005: only the user's approval can cause a provider write, and scheduled runs
// cannot write or spend. So the cron must never call fleet, whatever the flag says. Due rows are held, not stopped.
// fetch is always stubbed, and every test asserts the stub was never called.
import { afterEach, describe, expect, test } from 'bun:test';
import { createFakeD1 } from './fake-d1.js';
import { cleanFleetPods } from '../src/fleet-cleanup.js';
import worker from '../src/index.js';

const SECRET = 'fleet-service-secret-for-tests';
const PAST = '2026-01-01T00:00:00.000Z';
const FUTURE = '2099-01-01T00:00:00.000Z';
const NOW = '2026-06-01T00:00:00.000Z';
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function freshEnv(extra = {}) {
  const d1 = createFakeD1();
  return { DB: d1, FLEET_SERVICE_SECRET: SECRET, ...extra };
}

function addRow(env, id, login, until) {
  env.DB.raw.query('INSERT INTO fleet_pods (id, login, url, created, until) VALUES (?, ?, NULL, ?, ?)').run(id, login, PAST, until);
}

function rows(env) {
  return env.DB.raw.query('SELECT id FROM fleet_pods ORDER BY id').all().map((r) => r.id);
}

// A fetch stub that records every call. Any call is a provider write from a scheduled run, which the tests forbid.
function spy() {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return new Response('{}', { status: 200 });
  };
  return { fetch, calls };
}

describe('a scheduled run never writes to fleet (ADR 0005)', () => {
  test('a due row is held: no DELETE is sent and the row stays', async () => {
    const env = freshEnv();
    addRow(env, 'pod-a', 'alice', PAST);
    const s = spy();
    expect(await cleanFleetPods(env, s.fetch, NOW)).toEqual({ due: 1, stopped: 0, held: 1 });
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['pod-a']);
  });

  test('every due row is held, even when fleet would answer 200, 404 or 410', async () => {
    const env = freshEnv();
    addRow(env, 'a', 'alice', PAST);
    addRow(env, 'b', 'bob', PAST);
    const s = spy();
    expect(await cleanFleetPods(env, s.fetch, NOW)).toEqual({ due: 2, stopped: 0, held: 2 });
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['a', 'b']);
  });

  test('rows not yet due are left alone', async () => {
    const env = freshEnv();
    addRow(env, 'pod-later', 'alice', FUTURE);
    const s = spy();
    expect(await cleanFleetPods(env, s.fetch, NOW)).toEqual({ due: 0, stopped: 0, held: 0 });
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['pod-later']);
  });

  test('a missing FLEET_SERVICE_SECRET or DB binding calls nothing and keeps every row', async () => {
    const env = freshEnv();
    delete env.FLEET_SERVICE_SECRET;
    addRow(env, 'pod-a', 'alice', PAST);
    const s = spy();
    expect(await cleanFleetPods(env, s.fetch, NOW)).toEqual({ due: 0, stopped: 0, held: 0 });
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['pod-a']);
  });
});

describe('scheduled(): the hourly cron', () => {
  const ctxWith = () => {
    const pending = [];
    return { pending, waitUntil: (p) => pending.push(p) };
  };

  test('flag off is a no-op: nothing is queued and fleet is not called', async () => {
    const env = freshEnv();
    addRow(env, 'pod-a', 'alice', PAST);
    const s = spy();
    globalThis.fetch = s.fetch;
    const ctx = ctxWith();
    expect(worker.scheduled({ cron: '0 * * * *' }, env, ctx)).toBeUndefined();
    expect(ctx.pending.length).toBe(0);
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['pod-a']);
  });

  test('a flag other than exactly "1" is also a no-op', async () => {
    for (const v of ['0', 'true', 'yes', '']) {
      const env = freshEnv({ FLEET_CLEANUP_ENABLED: v });
      addRow(env, 'pod-a', 'alice', PAST);
      const s = spy();
      globalThis.fetch = s.fetch;
      const ctx = ctxWith();
      worker.scheduled({ cron: '0 * * * *' }, env, ctx);
      expect(ctx.pending.length).toBe(0);
      expect(s.calls.length).toBe(0);
    }
  });

  test('flag on runs the hold inside waitUntil and still sends no fleet call', async () => {
    const env = freshEnv({ FLEET_CLEANUP_ENABLED: '1' });
    addRow(env, 'pod-a', 'alice', PAST);
    addRow(env, 'pod-b', 'alice', FUTURE);
    const s = spy();
    globalThis.fetch = s.fetch;
    const ctx = ctxWith();
    worker.scheduled({ cron: '0 * * * *' }, env, ctx);
    expect(ctx.pending.length).toBe(1);
    await Promise.all(ctx.pending);
    expect(s.calls.length).toBe(0);
    expect(rows(env)).toEqual(['pod-a', 'pod-b']);
  });
});
