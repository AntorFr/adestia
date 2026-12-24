# Instance — install, configuration, settings screens, access, version

An Adestia instance is one server process, one configuration file, three roots on disk and the
shell a browser loads from it. This page holds what an owner does to bring an instance up and
keep it: install, configuration, the settings screens, sign-in and refusal, the version it
shows, the clock's switch. Stable identifiers: `B-n` needs, `P-n` journeys, `E-n` screens,
`AD-n` decisions.

## Index

| Page | Holds |
|---|---|
| `docs/systemes/instance/mcp.md` | outbound MCP servers (layers, authentication, health, per-person sign-in), inbound MCP and delegation, the shell tools, their entities and files |
| `docs/systemes/instance/instructions.md` | instructions and workspace, catalogues, memory stores, the agent's name, their entities and files |
| `docs/systemes/instance/bibliotheque-ecrans.md` | the library's screens: E-11 redone, E-40 to E-42, states, pills (`adestia-bibliotheque`) |
| `docs/systemes/instance/bibliotheque-parcours.md` | the library's needs B-42 to B-53 and journeys P-25 to P-29 |
| `docs/systemes/instance/bibliotheque-donnees.md` | the library's entities, store at schema 2, files, migration |
| `docs/systemes/instance/bibliotheque-decisions.md` | AD-45 to AD-56 and the tranches' decisions of the library |

| ADR | Decision |
|---|---|
| `docs/adr/0401-ad-22-server-repairs.md` | AD-22: conformance checked at boot, the configuration file keeps its mode, no re-export of `routes/` |
| `docs/adr/0402-ad-30-max-concurrent-turns-restart-setting.md` | AD-30: `maxConcurrentTurns` is a restart setting |
| `docs/adr/0403-ad-acces-refuse-1-refused-cookie.md` | AD-acces-refuse-1: a refused login leaves a short signed cookie and the shell asks who it was |
| `docs/adr/0404-ad-acces-refuse-2-logout-ends-provider-session.md` | AD-acces-refuse-2: logout also ends the provider's session |
| `docs/adr/0405-ad-version-1-version-from-changelog.md` | AD-version-1: a source install reads its version from `CHANGELOG.md` |
| `docs/adr/0406-ad-zombies-1-init-as-pid-1.md` | AD-zombies-1: the container's PID 1 is an init that reaps orphans |

## Needs

- **B-20** — "Remove" on an MCP server (E-10) asks first, in the shared sheet: the server's
  name, **Cancel** and **Remove**. Escape and Cancel keep the server. *(P-16)*
- **B-21** — The owner sets the number of simultaneous turns (`maxConcurrentTurns`) from the
  settings screen (E-14), like the other fields of `SETTING_GROUPS`, with the same "restart
  needed" mark. *(P-16)*

The needs the whole product holds (B-1, B-6 to B-10, B-13, B-15, B-16) bind every journey below.

## Installation and configuration

- **The image** (`Dockerfile`, `docker-compose.yml`): `/workspace` and `/data` are volumes,
  `adestia.config.yaml` is mounted at `/app/adestia.config.yaml`, extra `plugins/` and `skins/`
  folders are mounted, `CLAUDE_CODE_OAUTH_TOKEN` is in the environment (or the credential is
  armed from E-15). Port 8730, health at `/api/health`. The entrypoint is
  `tini -- node packages/server/bin/adestia.js` (AD-zombies-1).
- **Without docker**: `npm ci`, the two builds, then `node packages/server/bin/adestia.js [-c <path>]`.
- **The configuration file** `adestia.config.yaml`, in the working directory or at the path
  given by `--config`. Every key is optional; unknown keys are refused at boot; a `${VAR}`
  placeholder whose variable is unset is refused (`adestia.config.example.yaml`). A missing file
  is a first run on defaults. It is read at boot by `loadConfigFile` / `parseConfig`.
- **Three roots.** The data directory `dataDir` (default `./data`, `ADESTIA_DATA_DIR`; `/data` in
  the image) holds what the product writes for itself, never the agent's working directory.
  The workspace `workspace.root` (default `./workspace`, `ADESTIA_WORKSPACE`; `/workspace` in the
  image) is the agent's working directory, created at boot. The extension folders
  `extensions.pluginsDir` and `extensions.skinsDir` are read-only to the product.
- **Plugins and skins** are turned on by kind in `extensions.apps`, `extensions.features`,
  `extensions.tools`, with one skin in `extensions.skin`; being present is not being active.
  `extensions.sources` adds roots (a `repo` with a required `ref` and optional `token`, cloned
  into `<dataDir>/extensions` at boot, or a mounted `dir`); a bundled plugin wins over a source
  plugin of the same id. A restart applies a change. Problems (a plugin or skin refused, an
  unreachable source, a missing secret) show on E-19, except a refused skin, which is logged.
- **Boot checks.** The server checks the driver it arms against its descriptor: a driver that
  declares a capability it lacks the method of stops the boot with
  `Driver "<id>" is not conformant:` and one line per gap (AD-22). It then delivers the skills
  of `skills/`, each active plugin's skills and subagents, and the generated `this-instance`
  contract into the engine's folders; every turn carries a line pointing at that contract.
  `mcp.enabled` without `mcp.token` refuses the boot.
- **The clock.** `schedule.enabled: true` turns the clock on (off by default); the notes it runs
  and their screen belong to the plugins page (`docs/systemes/plugins.md`).
- **Turn limit.** `maxConcurrentTurns` (default 3, 1 to 16) bounds simultaneous turns; a turn
  past it is refused with a 429 and the chat says why (AD-30). Each running turn holds an engine
  process of roughly 300 MB.
- **Configuration file writes.** The file is written only by E-14 and by the Plugins page, only
  for the keys `SETTING_GROUPS` declares, in place, keeping comments and layout (`yaml`'s
  document API). A read-only file (ConfigMap, `:ro` mount) is reported by `writability` and not
  written. A save keeps the file's mode: a 0600 file stays 0600 (AD-22).

## Access and sign-in

- `auth.mode: none` — every request is the fixed user `local`; `host` defaults to `127.0.0.1` and
  a non-loopback bind logs a warning.
- `auth.mode: proxy` — the identity is the `auth.proxy.userHeader` header (default `remote-user`),
  groups from `groupsHeader`; a missing or doubled header is 401. The product trusts whatever
  reaches it.
- `auth.mode: oidc` — identity in the HMAC-signed cookie `adestia_session` (lifetime
  `sessionTtlMs`, default 12 h; secret `sessionSecret`, else random per process, so a restart
  signs everyone out). `allowedGroups`, when set, refuses the others (AD-acces-refuse-1).
  Each signed cookie (`adestia_session`, the login cookie, `adestia_refused`) carries a `kind`
  (`session`, `login`, `refused`); a cookie of another kind than the one read is absent, never
  a 500; a session cookie with no `kind` stays valid.
- Every signed-in identity can use every route: no owner/user distinction and no group check
  beyond `allowedGroups` — arming the credential, editing MCP servers, settings, catalogues,
  instructions, restarting, reading every delegation. Conversations are per user.
- `/mcp` is outside the session gate and gated by its own bearer (see `instance/mcp.md`).
- `returnTo` is read by `safeReturnTo`, which refuses a backslash and control characters and
  falls back to `/`: no open redirect through `/auth/login?returnTo=`.
- A root guard answers 403 to any non-GET/HEAD request whose `Origin` (else `Sec-Fetch-Site`
  `cross-site`) names another site than the served host (`X-Forwarded-Host` when a proxy sets
  it, else `Host`). A reverse proxy that rewrites `Host` without forwarding the original makes
  every write answer 403: pass `X-Forwarded-Host` or keep `Host`. Requests without those
  headers (tools, `/mcp`, peer `/callback`) pass.
- The route list of the public surface is matched exactly on the path without its query;
  `/mcp/x` stays behind the gate. A malformed `%` escape in a public path answers 403.

## Journeys

### P-1 — Reach the instance
A user opens the instance in a browser or from its installed icon, at a desk or on a phone.

1. The user opens the address; the shell asks `GET /api/instance`. While it waits, E-1 shows the loading gate (`LoadingGate`).
2. Under `auth.mode: none` there is no gate: everyone is the implicit user `local`. Under `auth.mode: proxy`, the identity comes from `auth.proxy.userHeader` (groups from `groupsHeader`); a request without the header gets a 401.
3. Under `auth.mode: oidc`, a 401 shows the sign-in gate on E-1 (`SignInGate`). The user presses **Sign in**, goes through `/auth/login` to the issuer and comes back through `/auth/callback` to the address they asked for (`returnTo`).
4. An account that signs in but is in none of `auth.oidc.allowedGroups` is not given a session: `/auth/callback` leaves the short `adestia_refused` cookie and redirects to `/` (AD-acces-refuse-1). E-1 shows the refused gate (`RefusedGate`): the title, a sentence naming the signed-in account and saying it has no access to this instance, and a **Sign out** button. **Sign out** posts `/auth/logout`, which also ends the provider's session (AD-acces-refuse-2); the user lands on the provider's login screen after **Sign in** and can enter another account, and an allowed account then enters normally.
5. If `/api/instance` fails in any other way, E-1 shows the fatal gate (`FatalGate`, "Adestia could not start") with the error message.
6. The user installs the PWA from the browser. The manifest is generated by the server (`/manifest.webmanifest`, `webmanifest.ts`): it takes its name from `name:` in `adestia.config.yaml`, failing that from the active skin, failing that it is "Adestia". Its icons (`/icon.svg`, `/icon-180.png`, `/icon-192.png`, `/icon-512.png`) come from the skin.
7. Offline, the service worker (`sw/sw.ts`, rules in `sw/policy.ts`) serves the cached shell for a navigation. `/api/` is never cached, so the instance request fails and the shell shows E-21: the fatal gate carrying the browser's network error, not a dedicated screen.
8. Under OIDC, the user signs out from the cog menu on E-15 (`POST /auth/logout`). This ends Adestia's session and, through the provider's `end_session_endpoint` (or `prompt=login` at the next sign-in when it has none), the provider's own (AD-acces-refuse-2).

### P-7 — Arm the agent's credential and choose the theme
The owner or a user adjusts this session without leaving the screen they are on.

1. The user opens **⚙** in the canvas header (`SettingsMenu`), which shows E-15. It closes on a click outside, on Escape or on navigation.
2. **Tokens** shows the credential state (`GET /api/auth/driver`): Armed, Refused upstream, Using the CLI's own credentials, No token stored here.
3. **Arm a token** / **Renew the token** starts the flow (`POST /api/auth/driver/begin`), and its screens follow the driver's `mode`. With `url+code` (claude-code), the user opens the link and pastes the code back, then **Validate**. With `device-code` (copilot-cli, codex-cli), the user enters the code shown at the link, then **I have approved — finish**. Both end with `POST /api/auth/driver/complete`. The contract also declares `api-key`, which no bundled driver uses.
4. The token stays on the server (`<dataDir>/secrets/<driver>.token`, mode 0600) and is never sent to a browser. **Forget it** removes it (`DELETE /api/auth/driver`), and **Cancel** stops a flow (`POST /api/auth/driver/cancel`).
5. **Appearance** offers System / Light / Dark, kept in this browser (`adestia.theme`). A skin with its own `scheme` sets the default.
6. Under OIDC, **Sign out** shows who is signed in. The last line shows "Adestia" and the published version number (as in the image tag, without the `v`; the dev image's tag is `main`, so it shows `main`). An image says its own (`ADESTIA_VERSION`); an installation from the sources says the number of the last release heading of `CHANGELOG.md` (AD-version-1). Only when neither is available does the line show "Adestia" alone.

### P-8 — Manage MCP servers
The owner wires the servers the agent may call, and each person connects to the servers that act on their behalf.

1. The owner opens the **Settings** tile (E-9, `#/settings`), then **MCP servers** (E-10, `#/settings/mcp`). There is one tile per server (`GET /api/mcp/servers`), showing where it comes from (the configuration, a plugin, or added here), whether it uses HTTP or a local process, and whether it is read-only.
2. Each server's health (`GET /api/mcp/status`) is the state the CLI reported when a turn last ran.
3. **Add a server**, or opening a server added here, shows its declaration as JSON. **Save** (`POST`/`PUT /api/mcp/servers`) checks it with the same grammar as the YAML file, and **Remove** deletes it (`DELETE`) after the confirmation E-33 (B-20). Such servers are kept in `<dataDir>/mcp-servers.json` and reached from the next turn. Secrets come back masked, and a masked value saved unchanged keeps the stored one.
4. Servers declared in `mcp.servers` or by a plugin are shown read-only. On a name conflict the configuration file wins.
5. For a server declared `identity: user` with `signIn: oauth`, the user presses **Connect** on the server's page or on the card in the chat ("… asks you to connect before it can act for you"). A window runs `GET /api/mcp/signin/:name`, the provider, then `/api/mcp/signin/callback`; the person's refresh key goes to `<dataDir>/mcp-signin.json`. **Not now** hides the chat card in this browser. A plugin may send the window to `/api/mcp/signin/:name?then=/path` to carry on to a page of this site after a successful connection; every end page announces its outcome to the other pages of the site on the `adestia.mcp-signin` channel.
6. A person who has not connected, or a turn with no person behind it (a schedule or a delegation), does not see that server at all. A plain `identity: user` server uses the person's OIDC token minted from `auth.oidc.reboundAudience`.
7. *(`adestia-bibliotheque`)* A server authorised from an imported component is listed with « from <component> » (a link to E-40). Editing it makes it the owner's; removing it (E-33, with its extra line) withdraws the authorisation, the component stays imported without that program.

### P-9 — Edit the agent's instructions and import from catalogues
The owner reads and corrects what the agent is told, and imports skills from git repositories.

1. The owner opens **Instructions** (E-11, `#/settings/instructions`, a tile of the Settings mosaic E-9; `#/instructions` redirects there). It shows one card per file in the engine's own folders (`GET /api/instructions`), grouped by when the engine reads them (standing instructions, `skills`, `agents`), with a search field.
2. Opening a card (`#/settings/instructions/<path>`) shows the plain text, which is saved byte for byte (**Save**, `PUT /api/instructions/<path>`). A button per place creates a new instruction there.
3. Files delivered by the product (core skills, plugin skills, the generated `this-instance`, catalogue imports) carry a **delivered** badge and have no Save; the server refuses writing them too. They are rewritten at every start.
4. **Importer** (E-41) and the menu **Gérer les catalogues…** (E-42) replace **Catalogues** (`adestia-bibliotheque`): catalogues are declared in E-42 (address, required ref, optional token, the automatic-update setting — `POST /api/instruction-catalogues`), components are imported, updated and removed from E-11, E-41 and E-40 (P-25 to P-29). E-12 and its item routes are gone.
5. E-11 sorts by origin (**Les vôtres**, **Importés**, **Fournies par Adestia**); an imported component opens its page E-40 and stays delivered (no Save, no delete of a member).
6. A restart re-lands each component at its pinned commit (B-46), within the 20 s limit kept from before; it never brings an upstream change except an automatic update a catalogue's own setting allows. Adestia looks for updates itself (B-47).

### P-10 — Edit the configuration from the browser and restart
The owner changes a setting of the instance without a shell on the machine.

1. The owner opens **Configuration** (E-14, `#/settings/config`, a tile of the Settings mosaic E-9; `GET /api/settings`). It names the file it writes to.
2. The form is built from `SETTING_GROUPS` in `packages/schemas/src/settings.ts`: `workspace.watch.enabled`, `workspace.watch.polling`, `workspace.watch.intervalMs` and `maxConcurrentTurns` ("Simultaneous turns", B-21, AD-30). Each field says whether its value is written in the file or is the default, and that it "applies after a restart".
3. On a read-only file (a ConfigMap, a `:ro` mount), a banner says so; the values stay visible and nothing can be edited.
4. **Save** (`PUT /api/settings` with the revision it read) writes `adestia.config.yaml` in place and keeps its comments. The file keeps its mode after a save (a file kept at 0600 stays 0600, AD-22). If the file changed on disk, the save is refused and asks for a reload. **Discard** throws the changes away.
5. The restart bar says "Saved, and waiting for a restart." **Restart now** (`POST /api/restart`) is refused while turns are running and says how many; **Restart anyway** sends `force`.
6. `routes/restart.ts` requests the restart; `bin/adestia.js` closes and boots the server again in the same process. The screen shows "Coming back…" until the instance answers again, or "The instance did not come back" if it does not. While it waits, the banner of E-32 shows above it once a probe fails (B-19).

### P-13 — Delegate to the instance from another agent
A calling agent (often another Adestia) hands this instance a task over MCP and comes back for the answer.

1. The owner sets `mcp.enabled: true`, `mcp.token`, `mcp.agentName` and optionally `mcp.description`. The instance refuses to boot when it is enabled without a token.
2. The calling agent connects to `/mcp` with `Authorization: Bearer <mcp.token>` (a wrong token gets a 401), names itself with `x-adestia-caller` and optionally gives `x-adestia-callback-url`.
3. It calls `ask_<agentName>` with `prompt`, and optionally `task_id` (to continue an earlier conversation) and `notify`. It gets a `job_id` straight away. Past `mcp.maxPending` running jobs, the call is refused as busy.
4. The task runs as a turn in a conversation kept under `dataDir/delegations`, one folder per caller.
5. The calling agent polls `ask_<agentName>_status` with the `job_id` until the answer comes back with a `task_id`. A job is forgotten `mcp.ttlMs` after it ends.
6. If the caller gave a callback URL, this instance sends a `{from, job_id}` ping to it when the job ends. On the receiving side, `POST /callback` accepts only a `from` naming one of its own outbound servers, checks the job with that peer's status tool, and then wakes its own agent with an unattended turn. The dedupe table is keyed by `(from, job_id)` and capped at 1000 entries.
7. A user opens **Delegations** (E-13, `#/settings/delegations`, a tile of the Settings mosaic E-9; `GET /api/delegations`): threads grouped by caller, with running/waiting markers. Opening one (`GET /api/delegations/:caller/:id`) shows it read-only, with no composer and no signature card (a signature request in the transcript is not drawn; the calling agent's user holds that ceremony).

### P-14 — Install and extend an instance
The owner deploys an instance and makes it their own.

1. The owner runs the image or the sources (see Installation and configuration): `/workspace` and `/data` as volumes, the configuration mounted, `CLAUDE_CODE_OAUTH_TOKEN` in the environment (or the credential armed in P-7). Port 8730, health at `/api/health`.
2. The owner writes `adestia.config.yaml`. Every key is optional, unknown keys are refused at boot, and `${VAR}` placeholders whose variable is unset are refused.
3. The owner turns plugins on by kind in `extensions.apps`, `extensions.features` and `extensions.tools`, and picks one skin in `extensions.skin` (`alfred`, `dobby`, `nestor`, `skippy`, or `default`). Plugins and skins are found in `extensions.pluginsDir` and `extensions.skinsDir`. A restart applies the change; the owner can also do it from the Plugins page (P-plugins-1). A plugin refused at boot (an invalid manifest) or in the browser (a module that would not import) is listed on E-19 under "Extensions refused"; a refused skin is only logged.
4. The owner adds `extensions.sources`. The repositories are cloned into `<dataDir>/extensions` at boot. Problems such as an unreachable or stale source or a missing secret show on E-19.
5. At boot, the product checks the driver it arms against its own descriptor (AD-22), then delivers its skills (`page-author`, `collections`, `plugin-author`, `skin-author`, `schedule-author`, `persona-author`), each active plugin's skills and subagents, and the generated `this-instance` contract (`introduction.ts`) into the engine's folders.
6. On a fresh instance whose instructions do not say who the agent is, the user talks to the agent in the chat (E-16). The `persona-author` skill has it ask for a name, a role and a voice, then write them into the instructions.
7. The user asks the agent for a plugin, a skin, a page or a schedule. The agent follows `plugin-author`, `skin-author`, `page-author`/`collections` or `schedule-author` and writes files the product loads after the owner names them and restarts.

The image's PID 1 is `tini`, which reaps the orphans of the `web` tool's browser and forwards `SIGTERM` to the server, whose graceful stop and restart loop are its own (AD-zombies-1).

## Screens

| E-n | Name | Route or where it opens | Component file(s) | What it is for | Journeys |
|---|---|---|---|---|---|
| E-1 | Gates | instead of the shell, before `/api/instance` answers or when it refuses | `app/Gates.tsx` (`RefusedGate`, `SignInGate`, `FatalGate`, `LoadingGate`), `useInstance.ts` | Say why the shell is not there: loading, sign in (OIDC 401), not allowed (an OIDC account in no allowed group, shown with its name), could not start | P-1 |
| E-9 | Settings mosaic | `#/settings` | `app/Preferences.tsx`, `Tile.tsx` | Four tiles: MCP servers, Instructions, Configuration, Delegations, with counts; a fifth, Plugins, with "N active of M found" (`adestia-plugins-reglages`); the Instructions tile counts imported components and updates (`adestia-bibliotheque`) | P-8, P-9, P-10, P-13, P-plugins-1, P-25 |
| E-10 | MCP servers (a server authorised from a component carries « from <component> » linking to E-40, `adestia-bibliotheque`) | `#/settings/mcp[/<name>]` | `app/McpServers.tsx`, `Settings.tsx` (`useMcpServers`), `styles/settings.css` | List servers with health; open one: state, per-person OAuth connect, JSON declaration editor, Save, Remove (opens E-33), add; loading and fetch-failed with Retry (`adestia-ajouts-mcp`) | P-8 |
| E-11 | Instructions | `#/settings/instructions[/<path>]` | `app/Instructions.tsx`, `app/instructions/`, `styles/tiles.css` | Redone by `adestia-bibliotheque`: **Les vôtres**, **Importés** (components with state pills and dependency trees), **Fournies par Adestia**; **Importer**, the **⋯** menu; open one of yours in a textarea, Save | P-9, P-25 to P-28 |
| E-12 | Catalogue pop-in | `Catalogues` button in E-11 | `app/CataloguePopin.tsx` (`.adestia-sheet`) | Add a git repository of instructions, list its items, import, Refresh; **removed** (`adestia-bibliotheque-plugin`), replaced by E-11 (redone), E-41 and E-42 | P-9 |
| E-13 | Delegations | `#/settings/delegations[/<id>]` | `app/Delegations.tsx` | Tasks other agents delegated, grouped by caller, with state chips; open one | P-13 |
| E-14 | Configuration and restart | `#/settings/config` | `app/Configuration.tsx`, `styles/settings-pages.css` | Form of `adestia.config.yaml` from the settings catalogue; read-only notice; Save/Discard; restart bar once a restart-bound value is written | P-10 |
| E-15 | Cog menu | ⚙ in the canvas header, any screen | `app/SettingsMenu.tsx`, `Settings.tsx` (credential panel), `styles/settings.css` | Agent token state and arming flow, theme (System/Light/Dark), sign out (OIDC), build version | P-1, P-7 |
| E-33 | Remove-server confirmation (for a server « from <component> » it adds one line: « Le composant X l'avait autorisé ; il reste importé, sans ce programme. ») | **Remove** on E-10 | `app/mcp/ConfirmRemove.tsx`, `app/mcp/ServerDetail.tsx`, `app/ui/Sheet.tsx` | Name the server and ask; **Cancel** / **Remove** (`adestia-ajouts`, B-20) | P-16 |
| E-40 | Component page | `#/settings/components/<catalogue>/<kind>/<name>`; a row of E-11 | `app/library/Component.tsx` (`adestia-bibliotheque`) | What the component brings, dependencies, access (programs, hooks), text, update, **Retirer** with its sheet | P-25, P-27, P-28, P-29 |
| E-41 | Import sheet | **Importer** on E-11 | `app/library/ImportSheet.tsx`, the shared sheet (`adestia-bibliotheque`) | Browse components, detail, name taken (notice, **Importer** disabled; the rename sheet and dependency tree come with later tranches; « Avant d'importer », the program consent, is built by `adestia-bibliotheque-programmes`), **Importer** | P-25, P-26 |
| E-42 | Catalogues window | **Gérer les catalogues…** in the **⋯** menu of E-11; **Ajouter ce dépôt comme catalogue** in E-41 | `app/library/Catalogues.tsx`, the shared sheet (`adestia-bibliotheque`) | Add, remove, the automatic-update setting | P-25 |

Routes: `#/settings/mcp[/<server>]` E-10, `#/settings/instructions[/<path>]` E-11 (E-12 opens over
it), `#/settings/delegations[/<conversation>]` E-13, `#/settings/config` E-14,
`#/settings/plugins` the Plugins page (`docs/systemes/plugins.md`), `#/settings/<anything else>`
redirects to `#/settings`, `#/instructions` redirects to `#/settings/instructions`.

### Roles × actions

No route distinguishes an owner from a user: `packages/server/src/auth.ts` resolves an identity
and nothing more. A **calling agent** is a peer reaching `/mcp`.

| Screen | Owner | User | Agent | Calling agent |
|---|---|---|---|---|
| E-1 | sees gates | sees gates | — | — |
| E-9 | open tiles | same | — | its delegations are counted |
| E-10 | add/edit/remove servers, connect | same (connect is per person) | uses the servers; health reported after a turn | — |
| E-11 (redone, `adestia-bibliotheque`) | write their own files, **Importer** (opens E-41), **Gérer les catalogues…** (opens E-42) | same | may write instruction files; imports by its tools | — |
| E-40 | read, **Retirer** (later tranches add apply, authorise, and the refusal when something needs it) | same | removes by its tool | — |
| E-41 | browse, **Importer** — disabled with its reason when a name is taken | same | lists and imports by its tools | — |
| E-42 | add, remove (refused with the list while a component comes from it), set the automatic-update setting | same | adds, removes, sets by its tools | — |
| (all four, offline) | buttons that write are disabled, the E-32 banner says why; reading stays | same | — | — |
| (all four, 401/403) | **refused**, not hidden: the read shows its message without Retry | same | — | — |
| E-13 | read | same | runs the delegated turns | creates the rows through inbound MCP `ask_<name>` |
| E-14 | edit, save, restart — only when the server got a `configPath`; else "does not expose its configuration" (the tile is still shown) | same | — | — |
| E-15 | arm the token, theme, sign out | same (token is the instance's) | — | — |
| E-33 | confirms or cancels a removal | same | — | — |

### States

Every state's words go through `t()` in the instance's locale; icons by state: ok / connected /
done / saved `check`; working / connecting / waiting / asking / pending `loader-circle`; failed /
refused / blocked `circle-alert`; restart pending (E-14) `rotate-ccw`; no token (E-15)
`key-round`; needs auth / degraded `triangle-alert`; unreachable / offline `wifi-off`; delivered /
read-only `lock`.

| E-n | States |
|---|---|
| E-1 | loading (`LoadingGate`: spinner and "Loading…"), sign-in, refused (names the account; without a name from `/auth/refused` it keeps the sentence « You are signed in, but your account is not in a group this instance admits »; the named form is « Connecté en tant que <name> — ce compte n'a pas accès à cette instance », button **Sign out** / « Se déconnecter »), fatal; four cards with an icon each, every string through `t()` |
| E-9 | normal, tiles with Lucide icons (plug, book-open, sliders-horizontal, handshake); counts absent when unreadable; loading (the shared row above the tiles until its four reads have answered or failed, tiles drawn throughout, no Retry; the Plugins tile's count is not waited for) |
| E-10 | list, empty ("None wired yet…", shared empty state), health tones each with an icon, needs-auth, connected/not, shadowed, read-only declaration, saving/saved/failed; loading (the shared row under the heading, no tiles, no "None wired yet", no "Add a server"); fetch-failed with **Retry** (first fetch only; a refetch after Save or Remove never shows loading and fails silently; health, `/api/mcp/status`, has neither); **Remove** opens E-33 |
| E-11 | list, empty, no match, file open, delivered (read-only, lock icon), saving/saved/failed, the name sheet for a new skill or agent; loading and fetch-failed with **Retry** for the list and for the open file (404 on the list is "this engine has no such folder"; 404 and 401/403 on a file have the message, no Retry) |
| E-12 | no catalogue, reading the repository, nothing importable, error, items; in the shared sheet (Escape, focus kept and returned, bottom sheet on a phone) (removed by `adestia-bibliotheque`; states of the new screens in « The library ») | — |
| E-13 | list by caller, empty (shared empty state), state chips with an icon, open conversation (read-only text, no signature card); loading and fetch-failed with **Retry** for the list and for the open conversation (404 and 401/403 on a conversation have the message, no Retry) |
| E-14 | loading (a spinner row), read error, not exposed (404), read-only, edited/default badges, saving/saved/failed, stale file, restart pending/asking/waiting/blocked/failed, each restart state with an icon; the "Simultaneous turns" field (number, min 1, max 16) in a group of its own with the "restart needed" mark; the offline banner E-32 and the restart-needed state are independent, both may show |
| E-15 | token states (stored, none, refused, arming flow, failed) with an icon, theme chosen (three-icon switch), signed in, version |
| E-33 | closed, open; no loading, empty or offline state of its own; long names wrap |

### Detail per screen

Every screen of this page uses the components of `docs/charte.md` § 4 and the icons of its § 2,
a visible focus ring, both themes, the four skins. Long content (a very long server name,
instruction path, caller name) truncates with an ellipsis and a `title`, never wraps a control
out of its row. Owner and user see the same; the agent sees none of them as a page — its work
shows on E-13 and E-19.

**E-1 Gates.** One centred card (`--surface-raised`, `--shadow`, 420 px max, 24 px padding): an
icon above the title, the sentence, the actions. *Loading*: spinner icon and "Loading…".
*Sign in (OIDC 401)*: lock icon, the sign-in link drawn as an accent button. *Refused*: alert
icon, the server's reason (the account's name when `/auth/refused` answers), **Sign out** as a
ghost button. *Fatal*: alert icon, "Adestia could not start", the error text in `--text-muted`.
On a phone the card is full width with a 16 px margin. No retry control exists. E-1 is the one
screen seen by everyone before any sign-in. The cached shell opened with no network reaches the
fatal gate with the browser's network error, drawn with a wifi-off icon when the failure is a
network failure (a thrown fetch, not an HTTP status); a dedicated offline screen does not exist,
the banner E-32 is the answer once the shell is open (E-21 belongs to the product page).

**E-9 Settings mosaic.** Tile order, labels and counts as in the table; counts absent when
unreadable. The MCP chip and subtitle both count the servers listed by `/api/mcp/servers`;
health from `/api/mcp/status` adds attention only for those names, so the two never disagree.
The Configuration tile stays drawn when the instance has no `configPath`.

**E-10 MCP servers.** Buttons are `.adestia-btn`: "Save" (accent), "Remove" (danger), connect
(neutral), "Add a server" (icon `plus`). The JSON declaration is a `.adestia-textarea`,
monospace. Health tones carry colour and an icon (check, circle-alert, loader-circle, wifi-off).
A read-only or shadowed declaration has no Remove button (hidden, not refused). Many or
long-named servers wrap in the tiles. Declarations are `GET /api/mcp/servers`; health is a
decoration that is silent when it fails ("no report, no panel").

| Situation | E-10 shows |
|---|---|
| declarations not answered yet (list, or an opened `#/settings/mcp/<name>`) | the heading stays; under it the shared loading row ("Loading…"); no tiles, no "None wired yet", no "Add a server" |
| declarations failed (first fetch) | the heading stays; the shared failure block: the message the request helper gives and **Retry**; no tiles; Retry shows the loading row again and fetches again |
| declarations answered | the list |
| a refetch after Save or Remove | the screen keeps what it shows (no loading row); a failed refetch is silent |

If the first fetch fails because the server is down, the failure block and the E-32 banner show
together. An opened `#/settings/mcp/<name>` whose name is not among the answered declarations
(removed from another tab) shows the list. The failure text is the request helper's: the
server's `error` as sent, else `en` "request failed (%n)" / `fr` « la requête a échoué (%n) »
with the HTTP status; with no answer at all, the browser's own network message (for example
"Failed to fetch"), and "request failed (0)" when the browser gives none. The button is `en`
"Retry" / `fr` « Réessayer ». The URL of a server is masked on output: userinfo and
query-parameter values are masked and restored when returned unchanged; a URL without secret
is rendered as is.

**E-33 Remove-server confirmation (B-20).** The owner presses **Remove** in the action bar of an
opened server (the button exists only for an editable, saved server). A `Sheet` opens, with
`NamePrompt`'s footer shape (Cancel on the left, the action on the right); on a phone it is the
bottom sheet.

```
desk / phone (bottom sheet)
┌ Remove server?                         ✕ ┐
│                                          │
│ “github” will no longer be wired.        │
│ Its declaration is deleted from this     │
│ instance.                                │
│                                          │
│                  [ Cancel ]  [ Remove ]  │   Cancel neutral, focused; Remove danger
└──────────────────────────────────────────┘
```

- Texts (`fr` in brackets): title "Remove server?" (« Supprimer le serveur ? »); body "“%name” will no longer be wired. Its declaration is deleted from this instance." (« « %name » ne sera plus branché. Sa déclaration est supprimée de cette instance. »), the name in the body's strong text, never truncated (it wraps); buttons "Cancel" / "Remove" (« Annuler » / « Supprimer »). The `fr` title and button say « Supprimer », the word of E-10's Remove label.
- **Cancel, the ✕, a click on the scrim and Escape all keep the server**: nothing is sent, the declaration and the draft are as they were, and focus returns to **Remove**.
- **Initial focus is on Cancel**, not on the ✕: an element marked `data-autofocus` inside a focus scope takes the initial focus (`ui/focus.ts`, AD-31). Tab stays trapped as in every sheet. **Remove** is never the default.
- **Remove**: the sheet closes at once (a second press is impossible), then `DELETE /api/mcp/servers/<name>` runs. Until the server answers, E-10's own **Remove** button is disabled (busy, as Save is while saving). Success: `useDeclaration.remove` leaves the opened server (`onOpen(undefined)`, back to the list) and refetches; focus does not return to **Remove**. Failure: the sheet stays closed and the error shows in the action bar of E-10 as a failed save does (`role="alert"`); the owner may press Remove again, which asks again.
- If the server is down when Remove is pressed, the DELETE fails: the alert above, and the offline banner E-32 shows too, independently.
- The sheet is local state of `ServerDetail`, not in the address: a reload cancels it. Same for owner and user; the agent never sees it.

**E-11 Instructions.** Group headers with an icon each; search is a `.adestia-input` with a
`search` icon; the three `+` create buttons carry a `plus` icon. The name asked for a new skill
or agent is asked in a small sheet with a field (`instructions/NamePrompt.tsx`): Enter confirms;
Escape, Cancel, an empty name or one `slug()` reduces to nothing closes the sheet and creates
nothing. The editor textarea is `.adestia-textarea`; "Save" accent; delivered files keep their
read-only mark with a lock icon.

**E-12 Catalogue pop-in — removed by `adestia-bibliotheque-plugin`** (`CataloguePopin.tsx` is gone; E-41 and E-42 replace it). What follows is its history. `<Sheet>` (Escape, focus trap and return, bottom sheet on a phone);
the repository field is a `.adestia-field`; "Import" and "Refresh" are buttons; an error shows
in the field's error slot, translated.

**E-13 Delegations.** Grouped by caller; state chips keep their words and colours and carry an
icon; empty state shared. A delegated conversation is read-only with no composer, so its
transcript is text only: a signature request is not drawn as a card and nothing replaces it; the
ceremony belongs to the delegating agent's user. `Delegations.tsx` passes `{ signatures: false }`
to the shared bubble.

**E-14 Configuration.** Wrapped like its siblings (`--tile-color` on loading, error and empty
renders). "Save" accent, "Discard" ghost, "Restart now" danger. The restart bar keeps its states
(pending, asking, waiting, blocked, failed) and each gets an icon. Fields are `.adestia-field`s;
badges keep their text. The row `.adestia-config__head` wraps between title and switch on a
phone. "Simultaneous turns" shares the row shape of "Scan period". While the screen waits for
the restart ("Coming back…"), the server does not answer, so E-32 shows above it; when the
instance answers both go.

**E-15 Cog menu.** `<Popover>` anchored to a `settings` icon button. Content top to bottom: the
agent credential block (state lines with an icon; "Arm a token" / "Renew the token" flow; the
`Armed` state), the theme switch (three icons; accessible names System / Light / Dark), "Sign
out" (ghost, `log-out`, only under OIDC), the build version line (the published number,
AD-version-1).

## Rules

- Secrets of a stored MCP server never leave the server; a value posted back equal to its mask
  means "keep the stored one"; a mask with no value behind it is refused.
- The agent credential is stored in `<dataDir>/secrets/<driver id>.token` (0600), handed to the
  CLI by environment variable (`CLAUDE_CODE_OAUTH_TOKEN`, `COPILOT_GITHUB_TOKEN`) or, for Codex,
  written to `codex-home/auth.json`; the browser sees a state and a date only.
- In `permissions.mode: open` (the default) the engine runs unasked in the workspace as the
  same OS user as the server and can read whatever that user can read: the data directory (0600
  does not stop the same user), the configuration file and the environment. The engine is
  handed only short-lived tokens per turn (`callerToken`, `serverTokens`); delegated turns get
  none.
- A plugin API receives only the secrets its manifest declares, the absolute `dataDir` and
  `workspaceRoot`, and runs in the server process; a name in `mcpAccess` lets it act on that MCP
  server as whoever calls it, the trust level of secrets.
- Writes are atomic (temporary file, then `rename`) for the stores of `dataDir`; the secrets are
  0600.
