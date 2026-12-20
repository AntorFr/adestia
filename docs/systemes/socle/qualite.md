# Socle — quality: the register of refactoring targets

The code carries each idea once (B-11) and the suite proves it (B-12). This page is the register of the fifteen refactoring targets `R-1` to `R-15`, each with the state it is in, and the rules that keep the closed ones closed. The decision that bound the pass that closed them is `AD-1` (`docs/adr/0002-ad-1-no-behaviour-change.md`); the debt removals and their guards are `AD-26` (`docs/adr/0016-ad-26-debt-removals-held-by-guards.md`). Page of the subsystem: `docs/systemes/socle.md`.

## Register

State: `closed`, with what holds it, or `kept: reason`.

| R | What and where | Why it costs | State |
|---|---|---|---|
| R-1 | The MCP `Authorization: Bearer` header selection, once in `packages/drivers/src/mcp-headers.ts` instead of one copy per engine driver | three copies of a security-relevant rule | closed: one module, pinned by a test |
| R-2 | Driver helpers shared: device-code `beginAuth` / `completeAuth` / `cancelAuth` (`device-code.ts`); `truncate`, `health`, `usageOf`, `classifyAuthError`, `explainAuthProblem` (`engine-aids.ts`) | drift between engines | closed: the engines pass their own tables; the one-line usage aliases are removed and `no-aliases.test.ts` guards them; the auth wrappers stay because the production drivers call them with their own table |
| R-3 | Boot and routes: `app.ts` mounts, every route is registered from `routes/`, `turn-limiter.ts` and `unattended.ts` hold the limiter and the unattended runner, `start()` is named stages | no single place said what is mounted | closed: the stage order is pinned by `start-order.test.ts`; `adestiaRunTurn` is a typed decoration |
| R-4 | `field()` once in `frontmatter.ts`; the catalogue route calls the refresh module | one idea, two copies | closed |
| R-5 | `server/src/frontmatter.ts` holds the frontmatter library the instructions, catalogues, schedule and shell tools use | a route module as a dependency | closed: bodies untouched |
| R-6 | Dead interface removed; test-only helpers removed from the production indexes; the remaining public types, test imports and boot entry points named below | the surface is limited to its consumers | closed: `node scripts/unused-exports.mjs` counts 157 entries, all named below, every internal-export row carrying its reason |
| R-7 | No comment points to a document absent from the repository | dead references | closed: `git grep` finds no comment naming `technique.md`, `ATELIER-3.md`, `PARCOURS.md` or "D44 côté cerveau" |
| R-8 | `eslint.config.js` says what its rules do; `npm run lint` (`eslint packages plugins`) covers `plugins/` and is part of the attested suite | a claim the gate does not keep | closed: `no-misused-promises` and `await-thenable` are on; `no-floating-promises` stays off (644 deliberate fire-and-forget sites) |
| R-9 | Test support written once: `packages/server/test/support/` | each new test copied the fake driver, `git()` and `mkdtemp` | closed |
| R-10 | Tests wait on signals, not delays | races dressed as delays | closed, see "Signals, not delays" |
| R-11 | One request path for the web: `app/request.ts` (`requestJson`, `requestRaw`, `jsonInit`, AD-11); `app/paths.ts` holds `prettify` and `folderOf` once; `toMessage` once in `chat/messages.ts` | about forty `fetchImpl(` sites and fourteen hand-rolled live guards | closed; `Delegations` passes `{ signatures: false }`, a known defect kept |
| R-12 | The giant components are short screens over parts: `Instructions`, `Configuration`, `McpServers` over `app/instructions/`, `app/configuration/`, `app/mcp/`; `App` over `CanvasHeader`, `Canvas`, `ScreenEdges`; `Home` over `Brief`, `Domains`; `Editor` over `useAutosave`, `useEditorSurface`, `usePageDrop`, `SaveStatus`; `Chat` over `ChatHeader`, `TabStrip`, `ConversationList`, `Thread`; `Composer` over `useUploads` | unreadable, untestable in parts | closed: no function of `App`, `Home`, `Editor`, `Reader` or `chat/` exceeds 250 lines (`node bench/long-functions.mjs packages/web/src/chat`), and the exports the tests import are kept |
| R-13 | The Copilot shell-tool CLI is a real file, `copilot-cli/shell-tool.mjs`, copied under `dist/` by the drivers `build` | untyped, unlinted source in a template string | closed: bytes pinned by a test, the file is linted |
| R-14 | The catalogue screens suite runs in `npm test` | a suite that looked green and never ran | closed, see "The catalogue screens suite" |
| R-15 | `zod` is declared in `packages/server/package.json` | worked only by hoisting | closed |

## How exports are counted (R-6)

`scripts/unused-exports.mjs` lists every named export of `packages/*/src`, except `packages/web` (its exports belong to the screens), that no other file under those sources imports, re-exports through an index, or names; it prints `file:name`, the sorted entries to stdout and the count to stderr. A name used only by `test/` counts as unused by production. A hit is a package public-contract type, an internal export kept for its tests, or a runtime entry point outside the graph; every other hit is un-exported or deleted. The TypeScript module graph uses the `tsconfig.base.json` source aliases and counts type imports, aliases and re-exports (including `export *`); a barrel has its own entries, its re-export consumes the original module's export. Namespace imports and literal dynamic imports or `require` calls consume the target's whole surface; an import type with a qualifier consumes its first name. Tests, `bin/`, bench scripts, plugins and computed module paths are outside the graph: check their runtime uses before removing a hit.

The final inventory is **157** entries: public contract types below, test-only exports retained under the R-6 arbitration, and the boot entry points. `splitFrontmatter` of `content` has a production importer through its index. The guard `packages/server/test/dette-exports-besoin.test.ts` reads this page: every row of the table below carries a reason and names an export that exists in its module, and the R-6 line states the count the script prints.

Public contract types (each row names the package index):

| Index | Types without another production importer |
|---|---|
| `packages/content/src/index.ts` | `AttributeSpec`, `BlockClaim`, `BlockContent`, `BlockContext`, `ColumnEntry`, `ColumnType`, `DiagnosticSeverity`, `FieldGroup`, `FieldKind`, `FrontmatterRead`, `Reference`, `Resolution` |
| `packages/drivers/src/index.ts` | `ArmedToken`, `ArmingFlow`, `AuthMode`, `AuthPrompt`, `AuthSource`, `AuthState`, `AuthStatus`, `Capability`, `ClaudeCodeOptions`, `CodexDriverOptions`, `ConformanceIssue`, `ContentBlock`, `CopilotDriverOptions`, `ExchangeOptions`, `McpOAuth`, `McpServerConfig`, `McpServerHealth`, `ModelInfo`, `ModelUsageEntry`, `OAuthFlowOptions`, `PendingAsk`, `Pkce`, `QueryFn`, `QueryHandle`, `QueryParams`, `QuotaReport`, `QuotaWindow`, `RawMessage`, `SdkMessage`, `ShellToolParam`, `SignatureRequest` |
| `packages/schemas/src/index.ts` | `LibraryLastChange`, `PluginBlockAttribute`, `PluginKind`, `PluginMcpServer`, `PluginTile`, `SettingGroup`, `SettingKind`, `SettingSource`, `ValidationIssue` |
| `packages/server/src/index.ts` | `ActivationConfig`, `AdestiaConfig`, `AgentFile`, `AppDependencies`, `ArmingFlow`, `AttachmentLimits`, `AttachmentOwner`, `AttachmentsConfig`, `AuthConfig`, `AuthMode`, `AuthOutcome`, `ClockOptions`, `Conversation`, `ConversationMeta`, `DelegationPort`, `DiscoveredPlugin`, `DiscoveredSkin`, `DiscoveryProblem`, `DriverConfig`, `ExtensionSource`, `ExtensionsConfig`, `FileKind`, `FilesOptions`, `HostProblem`, `Identity`, `Job`, `JobSeed`, `JobState`, `JsonRpcRequest`, `LoginState`, `McpConfig`, `McpDependencies`, `McpInConfig`, `McpServer`, `McpServerConfig`, `McpServerView`, `McpSource`, `McpTool`, `MissionPaths`, `OidcConfig`, `PageContent`, `PageInfo`, `PagesOptions`, `PermissionsConfig`, `PluginApiContext`, `PluginDiscovery`, `PluginPayload`, `ProxyAuthConfig`, `RequestLike`, `ScheduleConfig`, `ScheduleState`, `ScheduledNote`, `ScreenView`, `SessionPayload`, `SignaturesConfig`, `SkillAsset`, `SkillFile`, `SkinPayload`, `StartOptions`, `StartedInstance`, `StaticOptions`, `StoredAttachment`, `StoredMessage`, `StoredSecret`, `WatchConfig`, `WorkspaceConfig`, `WorkspaceFile` |

Internal exports kept for their tests, one reason per row (the index export of `isKnownBlock` is also
retained because those tests import the package index; web rows record the import paths kept
under R-12 and are excluded from the inventory count):

| Module | Exports | Importing tests | Reason |
|---|---|---|---|
| `packages/content/src/index.ts` | `isKnownBlock` | `packages/server/test/extensions.test.ts`, `packages/web/test/loader.test.ts` | package-index symbol that server and web tests import; no other public entry |
| `packages/content/src/reference.ts` | `formatReference`, `isValidId` | `packages/content/test/reference.test.ts` | pure id/reference units with no public entry; the grammar calls them only inside the module |
| `packages/content/src/validate.ts` | `frontmatterOf` | `packages/content/test/roundtrip.test.ts` | pure unit; the round-trip test needs the frontmatter it reads, which no public function returns alone |
| `packages/content/src/validate.ts` | `isEditable` | `packages/content/test/validate.test.ts` | pure predicate with no public entry; tested on cases `validate` does not surface alone |
| `packages/drivers/src/codex-cli/login.ts` | `readPrompt`, `saidSuccess`, `stripAnsi` | `packages/drivers/test/codex.test.ts` | pure parsers of the CLI output, pinned on raw strings; the login process itself is spawned |
| `packages/drivers/src/codex-cli/protocol.ts` | `SpawnedProcess` | `packages/drivers/test/codex.test.ts` | type of the spawn seam that tests fake; no production importer outside the module |
| `packages/drivers/src/conformance.ts` | `checkConformance` | `packages/drivers/test/claude-code.test.ts`, `packages/drivers/test/codex.test.ts`, `packages/drivers/test/conformance.test.ts`, `packages/drivers/test/copilot.test.ts` | the check itself, returning issues; `assertConformance` only throws, and the tests assert on the issue list |
| `packages/drivers/src/contract.ts` | `CAPABILITIES` | `packages/drivers/test/conformance.test.ts` | the capability list the conformance test compares the descriptors against |
| `packages/drivers/src/copilot-cli/login.ts` | `harvestToken`, `ptyLogin` | `packages/drivers/test/copilot.test.ts` | platform-dependent command and token harvest, pinned on their inputs; the PTY login is spawned |
| `packages/drivers/src/signatures.ts` | `signatureRequest` | `packages/drivers/test/signatures.test.ts` | single-text parser under `signatureRequests`; pinned on a text, not on a result tree |
| `packages/server/src/clock.ts` | `readState`, `writeState` | `packages/server/test/schedule.test.ts` | state file read/write the schedule test seeds and inspects directly |
| `packages/server/src/config.ts` | `DEFAULT_SESSION_TTL_MS` | `packages/server/test/auth.test.ts`, `packages/server/test/oidc-routes.test.ts`, `packages/server/test/oidc.test.ts` | default value the auth and OIDC tests compare cookie lifetimes against |
| `packages/server/src/instruction-catalogues.ts` | `CatalogueItem`, `materializeItem`, `scanCatalogue`, `withdrawItem` | `packages/server/test/instruction-catalogue-materialize.test.ts`, `packages/server/test/instruction-catalogue-materialize-links.test.ts`, `packages/server/test/instruction-catalogue-materialize-review.test.ts`, `packages/server/test/instruction-catalogues.test.ts`, `packages/server/test/catalogues-ensemble.test.ts` | the copy and scan primitives the library lands on (`library-land.ts` imports `materializeItem`); the routes no longer reach the others, and their tests pin the copy rules on a folder |
| `packages/server/src/introduction.ts` | `CONTRACT_NAME` | `packages/server/test/introduction.test.ts` | contract name the test compares the generated text against |
| `packages/server/src/io.ts` | `inFlight` | `packages/server/test/io.test.ts` | in-flight write counter the test observes directly |
| `packages/server/src/library-store.ts` | `LibrarySchemaError` | `packages/server/test/library-store.test.ts` | the error a store at an unknown schema throws; the test asserts the class |
| `packages/server/src/mcp-store.ts` | `MCP_MASK` | `packages/server/test/mcp-servers.test.ts` | mask value the test compares stored and listed secrets against |
| `packages/server/src/oidc.ts` | `identityFrom`, `isAllowed` | `packages/server/test/oidc.test.ts` | pure claim-to-identity and allow-list rules pinned on claims; the flow needs a live provider |
| `packages/server/src/routes/watch.ts` | `EventsOptions` | `packages/server/test/watch.test.ts` | type of the options the watch test builds |
| `packages/server/src/schedule.ts` | `GRACE_MINUTES`, `MIN_PERIOD_MINUTES`, `parseAt`, `parseEvery`, `parseNote` | `packages/server/test/schedule.test.ts` | pure parsers and bounds pinned on strings; reached otherwise only through files on disk |
| `packages/server/src/secrets.ts` | `ARMING_TTL_MS` | `packages/server/test/secrets.test.ts` | arming lifetime the test advances a fake clock by |
| `packages/server/src/settings-file.ts` | `coerce`, `replaceContents` | `packages/server/test/settings-file.test.ts` | pure coercion and rewrite units pinned on documents; no public entry returns them alone |
| `packages/server/src/shell-tools.ts` | `ulid` | `packages/server/test/shell-tools.test.ts` | id generator the test checks for shape and order |
| `packages/web/src/app/App.tsx` | `appTrail`, `screenView` | `packages/web/test/app.test.tsx` | retained at their original test import path after the shell split, as decided for the web exports (R-12) |
| `packages/web/src/app/Instructions.tsx` | `matches` | `packages/web/test/instructions.test.tsx` | retained at its original test import path after the charter split, as decided for the web exports (R-12) |
| `packages/web/src/editor/Editor.tsx` | `SaveStatus`, `savePage` | `packages/web/test/editor.test.tsx` | retained at their original test import path after the editor split, as decided for the web exports (R-12; AD-12 preserves test export paths) |

Runtime entry points outside the graph: `packages/server/src/start.ts` exports
`start` for `bench/launch.mjs` (a computed dynamic import of the built module),
and `start` / `loadConfigFile` for `packages/server/bin/adestia.js`. Both are
also imported by the server boot tests. Plugins use their own modules and
the host HTTP protocol, not the removed package re-exports; web source imports

## Shared test support (R-9)

One directory, `packages/server/test/support/`, never matched by vitest's `include` (no `.test.` in the names), imported by relative path.

| Module | Exports |
|---|---|
| `support/driver.ts` | `ScriptedDriver` (events, then `{ capabilities, hold, instructionPaths }` as constructor options), `RESULT`, `driverWith(overrides)` returning a `Driver` from a partial one, `scriptedDriver(script)` (a driver that records its `requests`) |
| `support/git.ts` | `git(cwd, ...args)` with the fixed author and committer (`T <t@example.org>`), `gitRepo(dir, files)`: `git init -b main`, write the files, one commit, return the HEAD sha |
| `support/tmp.ts` | `tmpDir(prefix)`: `mkdtemp` under `os.tmpdir()`, remembered; `cleanTmp()`: removes everything remembered; each file registers `afterEach(cleanTmp)` (`afterAll` when the tree is built once in a `beforeAll`) |

A test that needs a fake behaviour the module lacks extends the module with an option, never re-declares a driver. `packages/drivers/test` keeps its own fakes: R-9 aims at the server.

## Signals, not delays (R-10)

The rule is `CLAUDE.md`'s "A handshake waits for a SIGNAL", applied file by file:

- `callback.test.ts`, `mcp.test.ts`: `runTurn` is owned by the test and resolves a deferred on its first call; the test awaits the deferred, never `settle()`. A negative case awaits the last step the handler takes before that branch, then asserts.
- `restart.test.ts`: the `restart` stub resolves a deferred; the guard's refusal (409) is asserted on the response and on `await app.close()` having completed.
- A case where no signal can exist without touching production keeps its wait and says so; a delay is never lengthened.
- Clock waits are a clock the test owns: `background.test.ts` and `shell-tools.test.ts` use `vi.useFakeTimers()`; `pages.test.ts` sets the file's mtime with `utimes`; `watch.test.ts` waits on the stream's own frames, and a "nothing arrives" case writes a sentinel and asserts it is the next frame. The `deadline` timer of `nextBatch` bounds a wait, it is not one.
- `web/test/page-editor.test.tsx` ("tells the plugin when it takes the file…") waits on `[data-mounted]` and drains its promise chain with an async `act`; a one-second `waitFor` budget on a chain the test resolves itself runs out on a loaded machine.

## The catalogue screens suite (R-14)

`catalogues-ui-ensemble.test.ts` runs in `npm test`. Playwright is found by a plain `require` (the packages' `node_modules`, `NODE_PATH`), then through `npm root -g`; the bench (`bench/bench.mjs`, `bench/sweep.mjs`) resolves it the same way in its own code, a separate copy because the bench is `.mjs` outside the packages. A missing built shell is not a reason to skip when Playwright is there: a `beforeAll` runs the web workspace's `build:web` script once when `packages/web/dist-web/index.html` is absent, with `NODE_ENV=production` (under vitest the child would inherit `test`, vite would emit `react/jsx-dev-runtime`, which the shell does not keep external, and the page would die on a CJS `require("react")`). Without Playwright the suite skips and says so twice: in its title and in one `console.warn` line at collection. A skipped run is not a seen screen.

Rejected: building in the `test` script (every run pays, including those that never reach this suite); a vitest `globalSetup` (hides the cost from the file that needs it). Reversed if the build exceeds a minute in the pod: a `pretest` is then the honest place.

## Five greens

`npm test` runs five times in a row in the pod (a shell loop, its output kept outside the tree); a red names the flake, which is fixed by signal, never retried.
