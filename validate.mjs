// Checks every connectors/*.json. Run: node validate.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const AUTH = ['none', 'login.flisk.si', 'fleet-key', 'host-key', 'github-oauth', 'linear-oauth', 'google-api-key'];
export const ACCESS = ['read', 'write', 'spend'];

export function problems(file, m) {
  const out = [];
  if (`${m.service}.json` !== file) out.push('service must match the file name');
  if (!/^https:\/\//.test(m.origin || '')) out.push('origin must be an https address');
  if (!AUTH.includes(m.auth)) out.push(`auth must be one of: ${AUTH.join(', ')}`);
  if (!Array.isArray(m.capabilities) || !m.capabilities.length) return [...out, 'capabilities must be a non-empty list'];
  const seen = new Set();
  for (const c of m.capabilities) {
    if (!c.id || !c.title || !c.does) out.push(`${c.id || '?'}: needs id, title and does`);
    if (seen.has(c.id)) out.push(`${c.id}: id is used twice`);
    seen.add(c.id);
    if (!/^(GET|POST|PUT|PATCH|DELETE) \//.test(c.http || '')) out.push(`${c.id}: http must be a method and a path`);
    if (!ACCESS.includes(c.access)) out.push(`${c.id}: access must be read, write or spend`);
    if (c.access === 'read' && !/^GET /.test(c.http || '') && !(c.graphql === true && /^POST /.test(c.http || ''))) out.push(`${c.id}: a read action must use GET (a GraphQL read may POST when it says graphql: true)`);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dir = join(fileURLToPath(new URL('.', import.meta.url)), 'connectors');
  let bad = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const found = problems(file, JSON.parse(readFileSync(join(dir, file), 'utf8')));
    for (const p of found) console.error(`${file}: ${p}`);
    if (!found.length) console.log(`${file}: ok`);
    bad += found.length;
  }
  process.exit(bad ? 1 : 0);
}
