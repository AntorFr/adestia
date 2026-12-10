# MCP sign-in, seen from a plugin

Why `PluginApiContext.mcpAccess`, the `?then=` parameter of
`/api/mcp/signin/:name`, and the `adestia.mcp-signin` broadcast exist, and why
they take this shape rather than another. Read this before proposing a
different design: most of the alternatives were tried and stopped by a
constraint that is not visible in the diff.

## The situation

Adestia already connects a person to a `signIn: oauth` MCP server: the card or
tile opens `/api/mcp/signin/<server>`, Adestia runs the authorization code flow
with PKCE, stores that person's refresh key, and mints their access tokens for
each turn (`McpSignIn`). For most servers this is the whole story.

Some corporate MCP gateways add a second door. The case that motivated this
work is an AWS Bedrock AgentCore gateway that fronts Microsoft 365 (mail,
calendar, Teams) for a whole company:

1. **Gateway sign-in.** This is the OAuth flow Adestia already handles. Its
   result is a token for the gateway.
2. **Target consent.** It happens once per person and per target (here
   Microsoft Graph), at the target's own identity provider. The gateway does not
   ask for it at sign-in. It only shows up on the **first tool call**, as a
   JSON-RPC error carrying a URL to open (MCP URL elicitation, code `-32042`).
   Until the person opens that URL and accepts, every tool of that server fails.

The agent runtime (Copilot CLI, run headless by Adestia) does not surface that
elicitation to anyone. From the person's side, Adestia says "connected", the
tools are listed, and every mail or calendar request fails. The agent then
reports that the tool is unavailable, or switches silently to a weaker
workaround. Nobody can tell what is missing or how to fix it.

What the person needs:

- **To see**, outside any conversation, whether that service is actually usable
  for them: not connected, connected but consent missing, or ready.
- **One gesture to fix it.** That gesture runs the sign-in if needed, then the
  consent if needed, in the same window. It ends on a clear "ready" page that
  tells the open Adestia tabs to refresh their indicator.

## Why the work is split between core and a plugin

Everything specific to that gateway lives in a site plugin:

- the `-32042` elicitation;
- the `X-Auth-Onboarding` header that makes the gateway answer the probe without
  side effects;
- the choice of a read-only probe tool (`get_me`);
- the consent page URL `/auth/<target>`;
- the wording shown to people.

None of it belongs in Adestia's core (DESIGN.md: discovery by manifest, the
core knows no plugin or site by name). Another company's gateway will have
another second door, or none.

What the plugin **cannot** do alone are three generic things only the core
owns. They are what this change adds, and nothing more:

| Need of the plugin | Why only the core can provide it | What the core now offers |
|---|---|---|
| Call the MCP server **as the person** to probe the consent | The refresh keys and the minting live in `McpSignIn`; a plugin has no access to them | `mcpAccess(request, server)` |
| Send the person through sign-in **and then** to its own consent step | The sign-in flow belongs to the core and ends on its callback page | `?then=/same-origin/path` on `/api/mcp/signin/:name` |
| Tell the open shell tabs that a sign-in ended | The callback page is the core's | `BroadcastChannel('adestia.mcp-signin')` message `{ server, ok, problem? }` |

## The chosen design, piece by piece

### `mcpAccess(request, server)`

```ts
mcpAccess?: (request: FastifyRequest, server: string)
  => Promise<{ url: string; token: string } | undefined>
```

- **It resolves the caller from the request.** It uses `identityOf(request)`,
  the same identity the rest of the API uses, so a plugin always gets **the
  person who is calling**, never the instance's identity or another person's.
- **It only answers for servers declared `signIn: oauth`** with a URL.
  Otherwise, or when this person never connected, it returns `undefined`.
- **The token is minted from that person's own key**, through the existing
  `McpSignIn.tokensFor`. Refresh, caching and the per-server key fix all keep
  working as before.
- **It is a server-side function, handed only to plugin API routes.** The token
  never reaches a browser. The plugin-author skill tells authors to ask per
  request and never keep it.

### `?then=` on `/api/mcp/signin/:name`

- The path is stored with the pending authorization, never in the `state`
  parameter, and is followed by the callback page only on success.
- **Same origin only.** `samePath` accepts `/x` and refuses `//host`, `/\host`,
  schemes and whitespace, so there is no open redirect.
- This is what makes a single gesture possible:
  `/api/mcp/signin/<server>?then=/api/plugin/<id>/connect`. The plugin's
  `connect` route then checks the consent and redirects to the consent page, or
  shows "ready".

### The broadcast from the callback page

- The callback page posts `{ server, ok, problem? }` on the `BroadcastChannel`
  named `adestia.mcp-signin`. Any page of the same origin (shell, skin widget,
  plugin view) can listen and refresh its state without polling.
- Then the page either goes on to `then`, or closes itself as before.

### What the callback page keeps from v0.106.1

v0.106.1 already escapes the title and detail of this page and refuses a return
from an identity other than the one that started the sign-in. Both stay as they
are. The only new risk is the outcome put into the inline script: it is
JSON-encoded with `<` escaped, so a provider's words cannot close the script.

## Alternatives considered, and why they were not kept

- **Probe or handle the consent in the core.** This is vendor-specific behaviour
  (header, error code, consent URL), against the core's rule of knowing no site
  by name, and it would freeze one company's gateway into the product.
- **Let the plugin read the token store (`mcp-signin.json`) itself.** That
  couples a plugin to a private storage format and bypasses the per-person
  minting, refresh and cache. It also hands every key of every person to code
  that only needs the caller's access token.
- **Give the token, or a token route, to the browser** so a skin could probe the
  gateway directly. A bearer token for a company's Microsoft 365 would leave the
  server. Refused.
- **Show the sign-in and consent in an iframe or a dialog** inside the shell.
  Tested: impossible. The chain refuses framing at every hop: the gateway's
  `/authorize` and the Cognito pages behind it send `X-Frame-Options: DENY`, the
  enterprise identity provider (Entra ID) sends `DENY` too, and the consent page
  `/auth/<target>` sends `DENY` with `frame-ancestors 'none'`. The flow has to
  run in its own window.
- **Report back to the opener with `window.opener.postMessage`.** The window is
  opened `noopener`, and the cross-origin hops through the identity providers
  sever the opener anyway (COOP). A `BroadcastChannel` only needs the callback
  to land back on Adestia's origin, which it always does.
- **Poll a status route from the shell** instead of broadcasting. The plugin
  still offers a status route for page loads, but polling alone means a stale
  indicator for up to one interval after the person finishes, or a high polling
  rate. The broadcast makes it immediate, at no cost.
- **Rely on the agent runtime to surface the elicitation.** Copilot CLI run
  headless does not; with its built-in OAuth it also lists no tools at all. That
  is outside Adestia's control, and the person would still learn about the
  problem only in the middle of a turn.
- **Chain sign-in and consent with two separate clicks.** It works, but people
  stop after the first one: Adestia says "connected" and the tools still fail.
  `?then=` costs a few lines and removes that trap.

## What a plugin built on it looks like

This is the consumer that motivated the change: a site `feature` plugin, kept
outside this repository, in about 120 lines.

- `GET /api/plugin/<id>/status`:
  - calls `mcpAccess` and answers `{ connected: false }` when it is undefined;
  - otherwise answers `{ connected: true, consent: ok | needed | checking | unknown }`;
  - the consent comes from a `tools/list` and a call to the read-only probe
    tool with `X-Auth-Onboarding: true`;
  - an `ok` verdict is cached for 10 minutes, and probes are spaced by at least
    15 seconds.
- `GET /api/plugin/<id>/connect`:
  - not connected: redirects to `/api/mcp/signin/<server>?then=/api/plugin/<id>/connect`;
  - consent needed: redirects to the gateway's consent page;
  - ready: shows a "ready" page that broadcasts on `adestia.mcp-signin`.
- A skin widget shows the state as a small icon and listens on the channel.

## Tests

`packages/server/test/mcp-plugin-access.test.ts` covers:

- `mcpAccess` answers for the caller and only for `signIn: oauth` servers, and
  returns `undefined` when the person never connected;
- the callback page broadcasts the outcome, and goes on to `then` when it is a
  path of this origin;
- `then` refuses off-origin targets (another host, a scheme, a protocol-relative
  path);
- a failure is reported with its server, and the provider's words are never
  reflected as markup.

The existing MCP sign-in, servers and plugin-host suites pass unchanged.

## Out of scope

- No new UI in the core. The indicator belongs to a skin or a plugin view.
- No change to how turns get their MCP tokens.
- No storage format change. Existing sign-ins keep working.
