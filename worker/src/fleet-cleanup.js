// The hourly check on fleet computers (ADR 0110, migration step 2). ADR 0005: only the user's approval can cause a provider
// write, and a scheduled run cannot write or spend. So this cron never calls fleet. It selects the due rows of fleet_pods
// and holds them: no pending record exists for them, and no person approved the stop. Rows stay until an ADR amendment or a
// pending-based mechanism says how a stop may run. Nothing is logged, and the secret is never read.

const DUE_PER_RUN = 25;

// Counts the due rows (until before now, oldest first, at most DUE_PER_RUN per run). Makes no provider call.
export async function cleanFleetPods(env, _fetchImpl, now = new Date().toISOString()) {
  if (!env || !env.DB || !env.FLEET_SERVICE_SECRET) return { due: 0, stopped: 0, held: 0 };
  const { results = [] } = await env.DB.prepare('SELECT id FROM fleet_pods WHERE until < ? ORDER BY until LIMIT ?')
    .bind(now, DUE_PER_RUN)
    .all();
  return { due: results.length, stopped: 0, held: results.length };
}
