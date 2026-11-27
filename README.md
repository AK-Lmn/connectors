# flisk-connectors

One description per service of what it can do, so Flisk products and agents can share it.

**Status: first draft.** These are description files and a checker. Nothing here connects accounts, stores keys,
calls a service or enforces approval.

| Connector | Auth | Actions |
| --- | --- | --- |
| [fleet](connectors/fleet.json) | fleet API key | 6 |
| [host](connectors/host.json) | host API key | 5 |

Planned: GitHub, Google Maps, ads. See [docs/plan.md](docs/plan.md).

## Format

| Field | Meaning |
| --- | --- |
| `service`, `origin` | Name (same as the file name) and https address |
| `auth` | `none`, `login.flisk.si`, `fleet-key` or `host-key` |
| `capabilities[].id`, `title`, `does` | What the action is |
| `capabilities[].http` | Method and path |
| `capabilities[].access` | `read`, `write` (changes something) or `spend` (may cost money) |
| `capabilities[].returnsSecret` | `true` when the answer holds a credential. Do not log it or show it to a model |

`access` and `returnsSecret` are labels. Whatever uses a connector has to act on them.

`fleet.json` is also in `flisk-sh/chat` as `capabilities/fleet.json`. The two copies are not synced automatically yet.

## Check

```bash
node validate.mjs
node --test validate.test.mjs
```
