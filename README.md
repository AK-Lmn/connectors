# connectors

One description per service of what it can do, so Flisk products and agents can share it.

**Status: first draft.** These are description files and a checker. Nothing here connects accounts, stores keys,
calls a service or enforces approval.

| Connector | Auth | Actions |
| --- | --- | --- |
| [fleet](connectors/fleet.json) | fleet API key | 6 |
| [host](connectors/host.json) | host API key | 5 |
| [github](connectors/github.json) | GitHub OAuth | 4 |
| [google-maps](connectors/google-maps.json) | Google API key, billed | 2 |
| [maps](connectors/maps.json) | none (maps.flisk.si, free) | 3 |

Not yet: ads, which has no API to describe. See [docs/plan.md](docs/plan.md).

## Format

| Field | Meaning |
| --- | --- |
| `service`, `origin` | Name (same as the file name) and https address |
| `auth` | `none`, `login.flisk.si`, `fleet-key`, `host-key`, `github-oauth` or `google-api-key` |
| `capabilities[].id`, `title`, `does` | What the action is |
| `capabilities[].http` | Method and path |
| `capabilities[].access` | `read`, `write` (changes something) or `spend` (may cost money) |
| `mcp`, `capabilities[].mcpTool` | Optional: the service's MCP server and the tool there that does the same action |
| `capabilities[].returnsSecret` | `true` when the answer holds a credential. Do not log it or show it to a model |

`access` and `returnsSecret` are labels. Whatever uses a connector has to act on them.

`fleet.json` is also in `flisk-sh/chat` as `capabilities/fleet.json`. `maps.json` is a copy of `docs/capabilities.json` in `flisk-sh/maps`, which chat syncs as `capabilities/maps.json`. `check-chat-copy.mjs` fails when the two differ; CI runs it on pushes, pull requests and daily. It does not copy changes.

## Check

```bash
node validate.mjs
node --test validate.test.mjs
node check-chat-copy.mjs
```

## License

MIT, see [LICENSE](LICENSE).
