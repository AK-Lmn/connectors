# connectors

One description per service of what it can do, so Flisk products and agents can share it.

**Status: first draft.** These are description files and a checker. Nothing here connects accounts, stores keys,
calls a service or enforces approval.

| Connector | Auth | Actions |
| --- | --- | --- |
| [fleet](connectors/fleet.json) | fleet API key | 6 |
| [host](connectors/host.json) | host API key | 5 |
| [github](connectors/github.json) | login.flisk.si, `connect=github-read` | 9 (read only) |
| [linear](connectors/linear.json) | Linear OAuth (moving to login.flisk.si) | 5 |
| [google-maps](connectors/google-maps.json) | Google API key, billed | 2 |
| [maps](connectors/maps.json) | none (maps.flisk.si, free) | 3 |

Not yet: ads, which has no API to describe. See [docs/plan.md](docs/plan.md).

## Where connections live

Two repos, no third place:

- **`flisk-sh/login`** owns every sign-in and every *connect* flow: the GitHub OAuth app, the redirect, and what is kept afterwards. A site never has its own OAuth app or client secret. `login` hands a site a signed identity token, and for a connector a short-lived grant (GitHub today). A site that needs a connector asks `login`, not GitHub.
- **`flisk-sh/connectors`** (this repo) describes what each connector can do, so chat, agents and sites read one source. It holds no keys and connects nothing.

Provider keys that are not a user's own sign-in stay in fleet's and host's vaults.

GitHub (read only) is built: see [flisk-sh/login](https://github.com/flisk-sh/login). Linear still runs inside `flisk-sh/chat` (its own OAuth app and `linear_tokens` table) and is the next one to move into `login`.

## Format

| Field | Meaning |
| --- | --- |
| `service`, `origin` | Name (same as the file name) and https address |
| `auth` | `none`, `login.flisk.si`, `fleet-key`, `host-key`, `github-oauth`, `linear-oauth` or `google-api-key` |
| `connect` | For `login.flisk.si`: the option a site passes to `login.flisk.si/start?connect=...` to get a grant (`github-read`) |
| `capabilities[].graphql` | `true` on a GraphQL action that only reads: it `POST`s, and is still `read` |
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
