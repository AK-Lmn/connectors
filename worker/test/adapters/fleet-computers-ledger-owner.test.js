// The fleet_pods ledger is per owner: a pod_stop by another login must not forget the owner's row, or the hourly cron
// never stops the owner's computer and its billing keeps running. fleet answers 404 to a non-owner, which counts as stopped.
import { describe, expect, test } from 'bun:test';
import { createCatalog } from '../../src/catalog.js';
import { CATALOG } from '../../src/catalog.generated.js';
import { ENV, appAuth, harness } from '../support.js';

const FLEET_ENV = { ...ENV, FLEET_SERVICE_SECRET: 'fleet-secret-for-ledger-owner-tests' };

// fleet deletes a pod only for its owner; for anyone else it answers 404, as it does for a pod that is already gone.
const fetchFor = (log, ownerStatus) => async (url, init) => {
  const u = new URL(String(url));
  log.push({ method: init.method, path: u.pathname, login: init.headers?.['x-on-behalf-of'] });
  if (init.method === 'DELETE' && u.pathname === '/v1/pods/pod-alice') {
    const login = init.headers?.['x-on-behalf-of'];
    return new Response(null, { status: login === 'alice' ? ownerStatus : 404 });
  }
  throw new Error(`unexpected fleet call ${init.method} ${u.pathname}`);
};

const ledger = (h) => h.db.raw.query('SELECT id, login FROM fleet_pods ORDER BY id').all();

function seed(h) {
  const insert = h.db.raw.query('INSERT INTO fleet_pods (id, login, url, created, until) VALUES (?, ?, NULL, ?, ?)');
  const now = new Date().toISOString();
  const later = new Date(Date.now() + 2 * 3600_000).toISOString();
  insert.run('pod-alice', 'alice', now, later);
  insert.run('pod-bob', 'bob', now, later);
}

async function approvedStop(h, login, id) {
  const res = await h.post('/api/call', { connector: 'fleet-computers', action: 'pod_stop', args: { id } }, { auth: await appAuth(['write'], { login }), env: FLEET_ENV });
  const { pending } = await res.json();
  return h.post(`/api/pending/${pending.id}/approve`, {}, { auth: await appAuth(['approve'], { login }), env: FLEET_ENV });
}

describe('fleet_pods ledger forgets only the owner\'s row', () => {
  test('another login stopping a pod (fleet 404) keeps the owner row', async () => {
    const h = harness({ catalog: createCatalog(CATALOG), fetch: fetchFor([], 200) });
    seed(h);
    const approved = await approvedStop(h, 'bob', 'pod-alice');
    expect(approved.status).toBe(200);
    expect((await approved.json()).result.data).toEqual({ stopped: 'pod-alice', alreadyStopped: true });
    expect(ledger(h)).toEqual([{ id: 'pod-alice', login: 'alice' }, { id: 'pod-bob', login: 'bob' }]);
  });

  test('the owner stopping the pod forgets its row', async () => {
    const h = harness({ catalog: createCatalog(CATALOG), fetch: fetchFor([], 200) });
    seed(h);
    const approved = await approvedStop(h, 'alice', 'pod-alice');
    expect(approved.status).toBe(200);
    expect(ledger(h)).toEqual([{ id: 'pod-bob', login: 'bob' }]);
  });
});
