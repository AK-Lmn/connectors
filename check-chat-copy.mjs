// fleet.json also lives in flisk-sh/chat. Fails when the two differ. Run: node check-chat-copy.mjs
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const res = await fetch('https://raw.githubusercontent.com/flisk-sh/chat/main/capabilities/fleet.json');
if (res.status === 404) {
  console.log('chat has no capabilities/fleet.json on main yet: nothing to compare');
} else if (!res.ok) {
  console.error(`could not read chat's copy: ${res.status}`);
  process.exit(1);
} else if (!isDeepStrictEqual(await res.json(), JSON.parse(readFileSync(new URL('connectors/fleet.json', import.meta.url), 'utf8')))) {
  console.error('connectors/fleet.json differs from chat/capabilities/fleet.json');
  process.exit(1);
} else console.log('fleet.json matches chat');
