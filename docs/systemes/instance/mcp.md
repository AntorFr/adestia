# Instance — MCP in and out, and the shell tools

Part of `docs/systemes/instance.md`. Three surfaces: the servers the agent calls (outbound MCP),
the channel other agents use to delegate work here (inbound MCP), and the tools the instance
hands its own agent (shell tools). Screens: E-10, E-13, E-33; journeys P-8, P-13; needs B-20.

## Outbound MCP — what the agent can call

Servers come from **four sources, one materialization**:

1. **Operator layer** — the `mcp:` block of `adestia.config.yaml`: stdio (`command`) or HTTP
   (`url`) servers, env with `${VAR}` secret interpolation resolved server-side. The canonical
   surface.
2. **Plugin layer** — a plugin manifest may declare (or ship) MCP servers: active plugin, server
   wired; inactive, nothing; the rule of plugin APIs. `headers` is the operator's alone and
   absent from the manifest schema: a plugin carrying a bearer would put a credential in a
   folder anybody can drop into.
3. **Shell layer** — `<dataDir>/mcp-servers.json`, written from E-10 (`server/src/mcp-store.ts`).
   The one writable layer. The shell does not rewrite the YAML: a serializer strips the
   operator's comments, and the file is often mounted read-only. The shell has its own file and
   the operator keeps theirs.
4. **Workspace-native layer** — the CLI's own MCP config (`.mcp.json`, …) is the user's and the
   agent's business: Adestia neither parses nor translates it.

**Materializing 1+2+3 is a core responsibility.** The core merges the layers before a driver
exists and hands the result over; a driver is never given a discovery mechanism. Name conflicts
are reported by name and the operator layer wins over a plugin. Between the shell layer and the
other two, **neither wins: a collision is refused** when somebody tries to add the name; the
config still takes the case that arises afterwards (a name added to the YAML behind a stored
server) and E-10 says so on the server it silenced.

The writable layer is safe to hand a browser because **the grammar is the config's own**
(`readMcpServer`, shared with the YAML reader), and **a secret never leaves the server**: every
`env` and `header` value and the two `auth` credentials come back as a mask (`MCP_MASK`), and a
value posted back equal to the mask means "keep the one you hold". The file is written 0600
through a temporary file.

The layer is **live**: both drivers build their server map at the spawn site, from a function,
so a server added from E-10 is wired on the next turn. Per driver, the materialization differs:

- **Claude** receives the map as an argument to each turn. Nothing on disk.
- **Copilot** receives a file, handed over with `--additional-mcp-config`, written into the
  driver-owned home (`adestia-mcp.json`, 0600); its own `mcp-config.json` is never touched. The
  flag takes a path rather than inline JSON, because inline would put every bearer into `ps`.

### A server authenticates itself

A hub validates short-lived JWTs, so a static bearer works for an hour and stops. A server
declares an OAuth identity (`auth: {tokenUrl, clientId, clientSecret, scope?, audience?}`) and
the product mints, caches and refreshes it, writing `Authorization` at the spawn site, once per
turn.

- **No relay process.** The map is built per turn, so no subprocess holds a mutable token;
  Copilot's file is rewritten per turn for the same reason.
- **Cached by identity, not by server.** Addons of one hub share credentials: nine addons cost
  one token exchange. Concurrent turns await the same exchange instead of racing it.
- **`client_secret_basic`.** The credentials-in-body variant is refused by some providers with a
  bare `invalid_client`, which reads as a wrong secret.
- **A server whose token cannot be minted is omitted**, never called unauthenticated: an absent
  server reads as an absent server, not as a broken tool. A provider being down costs those
  servers, never the turn; a refusal is never cached.

MCP tools run like any other tool (their own servers carry the authorization).

### Health

Server health is a driver capability (`mcpStatus`), reported off the session: both CLIs announce
their servers when a session opens, and probing would mean opening one. Health is five states
plus `unknown`, never a boolean: `needs-auth` is a job for a person, not a failure. `unknown` is
the answer before a first turn, where an empty list would say the configured servers do not
exist. E-10 shows it with a tone and an icon.

### Per-user rebound and background reach

- **Per-user rebound.** A user-scoped addon declares `identity: user` and is reached with a token
  carrying the caller's identity, minted per turn from that person's stored refresh token
  (`offline_access` at login; audiences frozen into the grant, `reboundAudience`; keys in
  `user-tokens.json`). A turn with no caller does not see such a server. In `proxy` auth mode
  this is structurally impossible: the product holds no token to refresh.
- **Background reach.** `background: true` opens a server to the clock's turns and to callback
  wakes, never to inbound delegations: an agent allowed to delegate here must not read anybody's
  mail by ricochet. Such a turn acts as the one person whose rebound key the instance holds; two
  keys are a loud refusal, never a choice, and no subject is written in the config (the store
  is keyed by the provider's opaque `sub`). Writes are held at the hub's façade; the flag governs
  background visibility alone. It is binary on purpose: a per-tool allowlist the engine cannot
  enforce would be a promise worn as a guardrail. A failed background mint logs at every
  affected turn and stands as a banner in the shell (`background.ts`, `backgroundTrouble` on
  `/api/instance`).

### Signing in to a server that is its own authorization server

An mcp-auth style proxy federates the household identity provider and mints its own tokens after
an interactive login: the rebound token is foreign currency at that door. Such a server declares
`identity: user` plus `signIn: oauth`. **Connecting is a person's gesture**, done once, from the
product: the instance reads the server's OAuth metadata, registers one client for itself
(dynamic client registration), sends the person through authorization-code + PKCE and keeps
their rotating refresh key (`mcp-signin.ts`, one 0600 file, hashed user keys).

- Two surfaces raise the flow, one mechanism behind both: a **card in the conversation** and a
  button on the server's page in E-10. The card's trigger is the state, not a failure: it rises
  on a conversation the person is talking in (the agent answered, or is answering) while a
  sign-in server has no key for them, sits under the reply where the agent says it cannot act,
  and carries a dismissal (per browser, `adestia.connect.hidden`); connecting clears it
  everywhere. A disconnected server is omitted from the turn, so no tool of it exists to fail.
- Per person: each turn is handed tokens minted from its caller's keys (`TurnRequest.serverTokens`);
  a driver never falls back to the rebound token for a `signIn` server — a wrong-currency
  attempt reads as "failed" where the truthful state is "not connected".
- A user-login door stays per-user; a static multi-user token stays a `headers` entry.
- The return from the authorization server (`/api/mcp/signin/callback`) is accepted only from the
  identity that began the sign-in (`McpSignIn.complete` compares it to the pending flow before
  any code exchange; a refusal writes no key and leaves the pending flow intact); its end page
  escapes every received text.
- `GET /api/mcp/signin/:name?then=/path` keeps a same-site path (one leading `/`, no `//`, no
  `\`, no space) in the pending flow, never in `state`; after a successful connection the end
  page goes there. The end page, success or failure, first posts `{server?, ok, problem?}` on the
  `BroadcastChannel` `adestia.mcp-signin`.
- A plugin whose manifest lists a server in `mcpAccess` (names only, distinct from `mcpServers`,
  the servers it brings) gets `mcpAccess(request, server)`: `{url, token}` minted at each call
  from the caller's own key, `undefined` for a name not declared, a server not `signIn: oauth`,
  or a person not connected. At mount, a declared server the instance lacks is a `degraded`
  problem `missing-mcp-server`, a non-oauth one `mcp-server-not-oauth`. No route returns a token.

Inbound MCP has no default allowed-hosts baked into the product.

## Inbound MCP — the delegation channel

Another agent delegating work here is a channel of the product, not a side door to
`/api/turn`. The contract is asynchronous: `ask_<agent>` returns a job id at once,
`ask_<agent>_status` collects the answer, and behind the job sits a real conversation.

**Two identifiers, two lifetimes.** A `job_id` names one ask: in memory, forgotten
`mcp.ttlMs` (default an hour) after it settles, dead with the process, the turn it carried
included. A `task_id` names the conversation the job ran in: on disk, it survives restarts, and
passing it back to `ask` continues the same conversation (the same turn desk, conversation store
and session line as the chat).

**The channel separation is the authorization boundary.** Delegated conversations belong to
callers (agent names from the `x-adestia-caller` header, validated against the agent-name
grammar), in their own store under `dataDir/delegations` — plain directory names, enumerable,
because E-13 lists callers nobody signed in as. A `task_id` resolves only inside its channel: an
agent never resumes a person's chat conversation and the chat routes never open a delegation.
Behaviours that differ — unattended, the delegation frame, one job per conversation instead of
the chat's queue-and-merge — are properties of the channel, not conditionals on a shared path.
The conversation stores the raw request; the frame is applied at the driver boundary only.

**The callback is a door of its own and grants nothing.** When this instance delegates outward,
the peer pings `POST /callback` once the job settles. The ping is content-free (`{from, job_id}`,
both closed grammars — nothing a model reads raw arrives through the tokenless door); the
receiver verifies the pair against the sender's own status tool with credentials it holds by
definition, and wakes its agent with a locally templated prompt to collect the answer over the
authenticated pull path. A forged ping buys one poll that finds nothing; a loop is structurally
impossible. The caller declares its door per connection (`x-adestia-callback-url`, an URL parsed
and stripped of schemes and credentials, never a secret); no peer table exists. The dedupe table
is keyed by `(from, job_id)` and capped at 1000 entries. The peer's JSON-RPC errors never count
as settled.

**The person gets a window, not a desk.** E-13 (Settings → Delegations) lists the agents that
reach this instance, read-only: typing into a delegated conversation would inject a turn into a
conversation its owning agent believes it holds alone.

**Access.** `/mcp` (and `/mcp/`) is outside the session gate and gated by its own bearer
`mcp.token` (`timingSafeEqual` after a length check); `mcp.enabled` without a token refuses the
boot; `/mcp/anything` is not served and GET answers 405. The caller name separates threads, it
does not authenticate callers: `x-adestia-caller` must match `AGENT_NAME`
(`^[a-z][a-z0-9_-]{0,31}$`) else `agent`, and `task_id` goes through `isSafeId` before any disk
access. `/callback` is public and grants nothing.

## Shell tools — the agent acting on its own instance

The instance hands its agent tools that act on the product itself — `rename_conversation`,
`new_id` and `find_pages` (`server/src/shell-tools.ts`). A future tool is designed by walking
these rules.

- **Three surfaces, never confused.** The public surface (UI and `/api/*`, user auth), the
  external MCP surface (`ask_<agent>`), and the instance's own organs, which only its agent may
  reach. The organs live on a **unix socket** (`<dataDir>/shell-tools.sock`, 0600, chmod after
  listen; `<tmpdir>/adestia-<sha256(dataDir)[:8]>.sock` when the first would exceed 100 bytes),
  not on a port: a socket cannot be mis-exposed.
- **One registry, readers generated.** A tool is a name, a description, a string-typed schema and
  a handler. The MCP tool list, the schema validation and the in-process host derive from the
  registry: a new tool is an entry, never a mechanism. Handlers never learn the transport.
- **The target is implicit.** A call carries a title or nothing; which conversation it lands on
  is resolved server-side from context minted at the spawn site (the one place that holds
  `userId` and `conversationId` together): by closure in-process, by an opaque per-turn token
  over the socket. `sessionId` plays no role.
- **Transports: hosted where possible, bridged everywhere else.** The claude-code driver is handed
  a live MCP server instance (`toolsHost`, injected at boot); handlers run in the server process.
  Every external-binary engine gets the same tools as one more stdio MCP server: a generic bridge
  (`<dataDir>/shell-tools-bridge.mjs`, fixed source, no secret) that pipes stdio to the socket
  and announces the turn token from its env. The bridge belongs to the server; a driver wraps it
  in its config shape. Engines respawn stdio servers on every turn, so the env token is fresh; a
  dead socket degrades to a failed server without hurting the turn; per-turn context is closed
  over at spawn, never held on the instance.
- **A third transport, when a registry filters MCP away.** `driver.shellToolsTransport: shell`
  (copilot only) writes a small CLI under the driver's home (`adestia-tool.mjs`) and arms the
  socket path and the turn's token in the child's environment, so the tools ride the ordinary
  execute tool; no MCP server is declared. Everything above the last hop is the same. Discovery
  is the cost: the workspace's instructions must say the CLI exists and how it is called
  (`node "$ADESTIA_TOOL_BIN" list`, then `call <name> '<json>'`); the core writes no such prose.
- **Tools answer.** Every call returns synchronously, success text or a failure worded for the
  agent: the agent is the conversational surface. A one-way signal block in the output is the
  contingency for an environment that forbids both exec and MCP, nothing else.
- **Tool or convention is a product decision per capability.** A tool encapsulates an evolvable,
  server-authoritative behaviour (`new_id`: the canonical ULID scheme can change without
  re-teaching any agent); a convention costs nothing. **The author of an object mints its id**:
  server-created records get server UUIDs, agent-authored content uses the tool or the domain's
  own scheme.
- **Stakes are declared per tool.** `rename_conversation` and `new_id` are benign (a rename is
  reversible by construction); a destructive tool reopens the posture and confirmation debate.

### `find_pages` — where a subject is written down

A locator, not a filesystem: it searches the index (path, title, tags, frontmatter), never reads
a page and never looks inside one. A search for a word that lives in a body answers, in those
words, that nothing was searched inside the pages and that Grep is where that lives.

- It answers a line per page carrying what the page is: where it sits, its title, its `type`, its
  `domaine`, its status — what makes the next step a `Read` rather than another search.
- It rides the index the reader needs (`listAll`, `parseFrontmatter`, `titleOf`, the pages API's
  own), so the tool and the browser agree about what memory contains.
- Cap of 60 rows that says how many there are and what would narrow them; a field the page never
  declared is omitted; the store is named on a line only when the answer mixes stores, else
  hoisted into the header. Filters take comma-separated alternatives.
- Rejected, each against a fact: matching by content (it is `Grep`); a cache of the index (a
  private copy starts drifting); a `finished` filter (`status` carries it); nesting the answer as
  JSON (a table read once costs less than a structure to parse).

Rejected for the whole surface: extending `TurnEvent` with action events (a one-way stream cannot
carry replies); resolving the conversation from `sessionId` (fragile, absent on turn one); the
agent calling `/api/*` with `curl` (a durable allowlist for `curl` opens the whole web and the
token lands on argv); an HTTP MCP endpoint on the app's own listener (the surface confusion).

## Entities and files

- **MCP server (outbound)** — a server the agent may call. Four origins merged per turn: the
  config's `mcp.servers`, an active plugin's manifest, the screen's own file `mcp-servers.json`
  (only these are editable, from E-10; a name already held elsewhere is refused), and the CLI's
  own config (untouched). Secrets are masked (`MCP_MASK`) before reaching the browser.
- **Per-person MCP sign-in** — for `signIn: oauth`: one dynamic client registration per server
  for the instance, one rotating refresh key per (server, person) in `mcp-signin.json`, each
  minting from its own key even when several servers share one `tokenUrl|clientId`. Per-person
  OIDC refresh tokens for `reboundAudience` live in `user-tokens.json`.
- **Delegation thread** — a conversation opened by a calling agent through `ask_<name>`
  (`DelegationChannel`), stored like a conversation under the caller's plain name; `task_id` is
  the conversation id. The calling agent creates and continues it; E-13 reads it, read-only.
  In-flight jobs live in memory only.

| File | Format | Mode | Written by | When |
|---|---|---|---|---|
| `D/mcp-servers.json` | `{"servers":[McpServerConfig…]}` — `name`, `cliName?`, `identity?`, `signIn?`, `background?`, `command?`, `args?`, `url?`, `env?`, `headers?`, `auth?{tokenUrl,clientId,clientSecret?,refreshToken?,scope?,audience?}`, secrets in clear; 2-space indent + `\n` | 0600 | `McpStore.save` | add / edit / delete on E-10 |
| `D/mcp-signin.json` | `{"registrations":{"<server>":{clientId,clientSecret?,authorizationEndpoint,tokenEndpoint,redirectUri}},"keys":{"user\|<server>\|<userhash>":"<refresh token>"}}`, 2-space + `\n` | 0600 | `McpSignIn` | first sign-in to a server, each completed sign-in, each rotation |
| `D/user-tokens.json` | `{"<subject>":{"refreshToken","accessToken?","expiresAt?"}}` (`expiresAt` epoch ms, early by 60 s), 1-space indent, no final newline; access tokens are kept so a second turn within the hour does not call the provider again | 0600 | `UserTokens` | login, each refresh, drop on a refused refresh; `oidc` mode with `reboundAudience` only |
| `D/secrets/mcp-refresh.json` | `{"<tokenUrl>\|<clientId>": "<refresh token>"}`, 2-space indent + `\n` | 0600 | `FileRefreshStore` | each rotation of a config or plugin server's refresh token |
| `D/secrets/mcp-refresh.json.broken` | the previous file, set aside | as it was | `FileRefreshStore` | when the file parsed to something not a map |
| `D/delegations/conversations/<caller>/<uuid>.jsonl` | conversation JSONL; `<caller>` is the `x-adestia-caller` header if it matches `AGENT_NAME`, else `agent`; title is the first line of the request cut at 60 characters | default | `DelegationChannel` | each ask and its answer |
| `D/shell-tools.sock` | unix socket, newline-delimited JSON-RPC (MCP subset) behind a `bridge/hello` token | 0600 | `ShellToolsService.start` | boot; unlinked at close and before listening |
| `D/shell-tools-bridge.mjs` | fixed JS source (`BRIDGE_SOURCE`), no secret | default | `ShellToolsService.start` | every boot |
| `D/copilot-home/adestia-mcp.json`, `adestia-tool.mjs` | `{"mcpServers":…}` with tokens; the shell-transport CLI | 0600 / default | `CopilotDriver` | per turn |

`D` is `dataDir`. A corrupt `mcp-servers.json` reads as absent for what did not parse and writes
back only what parsed (`McpStore.list`); `McpSignIn` and `UserTokens` read absent or corrupt as
empty.
