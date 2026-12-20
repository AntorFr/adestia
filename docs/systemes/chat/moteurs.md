# Chat — the driver contract and the engines

A driver adapts one agent engine (a CLI or an SDK) to the chat. The product speaks to the
contract, never to an engine: the interface is generated from the capability descriptor, and no
driver name reaches the front. The chat's needs, journeys and screens are in `../chat.md`. The
code side of the contract (`packages/drivers/src/contract.ts`, `conformance.ts`, the three
adapters) is `ARCHITECTURE.md` § Driver contract, which stays in the map.

## Core and capabilities

The interface has a **mandatory core** and **optional capabilities**.

**Core.** Session lifecycle (create, resume, expire); one streamed turn as an event sequence
(`text-delta`, `tool-use`, `permission-request`, `result`); a stop carried as an abort signal on
the turn request (never a method looking a running turn up by a session id the caller cannot hold
yet); `env()`, a dictionary merged under the turn's own env at the single spawn site; the
capability descriptor; version and capability probing at startup (a flag set is never assumed).

**Paths: the driver names them, the core writes.** `skillsPath()` (where agent contracts are
delivered), `instructionPaths()` (prose the engine reads), `authorityPaths()` (files deciding what
it may do). Only the driver knows its harness, and only the core holds a filesystem writer: a
driver is never handed one it could point anywhere. Each is optional: a CLI without the concept
returns nothing and the product adapts, rather than assuming one CLI's layout is universal. The
engines keep the same natures under different names, and their zones overlap without being
identical.

`instructionPaths()` carries more than a place: each zone has its kind, `instruction` (read at the
start of every turn), `skill` (read when a task matches its description) or `agent` (a named
helper the engine hands work to), and, for a folder, the shape a new entry takes inside it
(`<name>/SKILL.md`, `<name>.md`, `<name>.agent.md`). The kind is declared, not read off the
folder's name: `agents/` means the same on the engines that exist and need not on the next, and a
guess files a zone under a heading that lies about when its text reaches the model. The shape is
declared for the same reason: a would-be subagent written as `.claude/agents/x/SKILL.md` is a
file no engine opens.

### `authManagement`

Arm and refresh the CLI's subscription token from the UI.

- A state machine per driver, one active arming session: `idle → starting → awaiting-input →
  exchanging → armed | error`, with a session TTL.
- `authStatus()` → `{state: absent|armed|invalid|unknown, savedAt?, expiresAt?,
  source: managed|cli-native}`. "No managed token" is a legitimate state, not an error: a CLI
  living on its own credentials works.
- `beginAuth()` → an interaction descriptor `{sessionId, mode, authorizeUrl?, inputLabel?,
  consent?, ttl}` with `mode` an extensible enum (`url+code` for Claude `setup-token`,
  `device-code` for Copilot login, `api-key`, `none`): the front renders the flow without knowing
  the CLI. `completeAuth(sessionId, secret)`, `cancelAuth(sessionId)`.
- `consent` is a sentence the user must tick before the flow may finish, for the case where the CLI
  itself stops on a human question mid-login (Copilot asks whether it may store the token
  unencrypted, the only form Adestia can harvest). A driver answering on the user's behalf would
  decide for them; leaving it unanswered hangs the login until the code expires. It is relayed
  generically: the front shows the sentence and gates the button, and never learns which CLI asked.
- Secrets are persisted by the core (a 0600 file in the data dir) and redelivered through `env()`;
  the browser only ever sees state, never the token.
- Expiry is reactive first-class: drivers emit `authInvalidated(reason)` on an upstream refusal;
  `expiresAt` is optional (Claude has no reliable date; Copilot PATs have no documented
  auto-refresh). A periodic health check may feed a "re-arm required" state.
- The pty or TUI scripting a driver needs (Claude's `setup-token` screen-scrape and its `\r`
  quirks) is internal to the driver. Conformance requires a fake-binary test suite replaying the
  CLI's observed behaviour.

### `usageMetrics`

Token usage, if the CLI exposes it.

- Baseline for drivers that have it: per-turn `{tokens in/out/cache, durations, perModel}`
  (Claude: `ResultMessage`, always emitted).
- `contextTokens` is not the turn's totals: context weight is what the next message re-pays (the
  input and cache of the last call). The harness makes one API call per tool step, and summing
  them is a lie.
- Optional sub-capabilities: `cost` (null-honest, API billing only); `contextBreakdown` (live
  totals, max and percentage; needs a connected SDK client; UI thresholds derive from the model's
  real window, never a hard-coded 60k/120k); `subscriptionQuotas` (normalised windows
  `{id, label, utilizationPct, resetsAt}` with mandatory `stale` and `fetchedAt`, and a
  server-side TTL cache, since the upstream endpoints are rate-limited and sometimes
  undocumented); `taskUsage` (sub-agent metrics); `liveTurnUsage` (the turn's event stream carries
  cumulative usage-delta events while the turn runs: Claude reports climbing output-token counts,
  and Copilot's JSONL is unproven).

### `modelSelection`

`listModels()` where the CLI can enumerate its offering; the chosen model is a per-conversation
(and per-turn) option passed at the single spawn site. Where enumeration is impossible, the driver
degrades to a config-declared list or the selector hides: the product never hard-codes a model
list. Claude Code enumerates; Copilot CLI has `--model`; Codex enumerates through `model/list`.

## Instruction delivery

A core responsibility, not a capability. One driver serves a workspace for its lifetime. The
user's instructions live in the native dialect of the chosen CLI (`CLAUDE.md` and `.claude/` for
Claude Code; `AGENTS.md`, `.github/copilot-instructions.md` and `applyTo` files for Copilot CLI,
which also reads `CLAUDE.md`) and Adestia never normalises or translates them: people ask the
agent to write instructions, and the agent writes its own dialect. Switching driver on an existing
workspace is therefore an assisted migration, not a config flip: the new agent rewrites the
instructions in its own dialect on request. `adestia init` scaffolds per driver, laying down the
files that driver's CLI reads. The one harness-neutral layer is Adestia's own, the plugin
agent-contracts, which the driver compiles into its best native form (Claude skills, Copilot
instruction sections), degrading to plain instruction text as the floor: a plugin works on every
engine without being rewritten.

The instruction screen groups what it lists by the kind of the zone it came from, and says under
each heading when that kind is read. The headings keep the engine's own words (`skills`, `agents`),
which are on the folder and in the file about to be opened; the sentence under them carries the
meaning and is translated. A kind the engine does not declare draws no group: Codex has skills and
no subagent folder, and a heading over an empty list reads as broken rather than absent. The
screen itself is in `instance/instructions.md`.

## The three engines

### `claude-code`

Agent SDK for TypeScript. Arming: the `setup-token` flow (`url+code`). Usage: full (per-turn,
context breakdown, subscription windows through `RateLimitEvent` and the OAuth usage endpoint,
with a cache and a stale fallback). Sessions live in the process's default home (`~/.claude`), so
a recreated container loses them: AD-28 marks the conversation and reruns the turn once. The turn
input is a stream that stays open while the CLI's background work lives: AD-outils-1.

### `copilot-cli`

Verified hands-on (binary 1.0.80 pinned; the facts are in `spikes/copilot-cli/REPORT.md`).

- Headless `copilot -p --output-format json`. The JSONL event schema was captured through a local
  BYOK mock provider, which also makes the whole driver testable in CI with no GitHub credential.
- Sessions through `--resume` and `--session-id` (the driver may choose ids), kept under a
  driver-owned `COPILOT_HOME`; permission policy through `--allow-tool` and `--deny-tool`; MCP
  through `mcp-config.json` under that home.
- Arming: `COPILOT_GITHUB_TOKEN` with a fine-grained PAT (classic `ghp_` tokens are loudly
  rejected as of 1.0.80, so shape validation is UX polish, not a guard against a mute failure), or
  a relayed device flow. The three unauthenticated error states are stderr prose with empty stdout,
  never JSONL.
- No auto-refresh: reactive invalidation plus a health check. The binary self-updates by default,
  so the driver pins it (`COPILOT_AUTO_UPDATE=false`).
- Usage taps, richest first: the driver-owned `session-store.db` (per-call tokens and AI-credit
  units), the JSONL `result.usage` line, the OTel file exporter. The AI Credits billing API is the
  only quota source (daily aggregates, a separate billing-scope token): real-time is never
  promised.
- `--acp` (Agent Client Protocol server) is a candidate transport to evaluate against JSONL.

### `codex-cli`

Verified hands-on (binary 0.154.0 pinned; `spikes/codex-cli/REPORT.md`), built on
`codex app-server` rather than `codex exec`: the exec surface forces `approval policy = Never`, so
the engine's own questions have nowhere to go, while the protocol carries them as requests the
turn waits on.

- One app-server process per turn, resuming the thread: codex starts its MCP servers once per
  thread, so a longer-lived process would hand turn 2 a shell-tools token the socket has already
  revoked.
- Arming is a file (`auth.json` under a driver-owned `CODEX_HOME`; `OPENAI_API_KEY` in the
  environment is ignored), by relayed device flow (no pty, nothing to consent to) or by a pasted
  key, which the CLI does not validate, so the driver shape-checks it.
- The first driver to enumerate its models for real (`model/list`, filtered by entitlement) and to
  declare `subscriptionQuotas`: two windows with a percentage and a reset time, pushed after every
  turn.
- In the `open` posture it runs the CLI with `danger-full-access` and lets the container be the
  bound. A command codex's own sandbox refuses emits no event at all, so a trace under a sandbox
  cannot be trusted to show what was refused: that cost is confined to `ask`.
- Sessions live under `<dataDir>/codex-home`: a restart or a recreated container loses nothing.
