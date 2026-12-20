---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-1 — The plugin ships a filtering relay in front of `@playwright/mcp`, and removes three tools there

## Context and problem

The `web` plugin (kind `tool`, `extensions.tools: [web]`) lets the agent read a page that plain fetching is
refused: a headless Chrome launched on demand in the agent's pod, driven through `@playwright/mcp`. It has no
screen, page, route or stored data: it is an MCP server, a skill and an image layer. Out of scope, and staying
out: a search engine, signing in to accounts, persistent cookies, a browser shared across the cluster.

## Decision

**Invariant.** With the plugin on, the agent sees the browser tools minus `browser_run_code_unsafe`,
`browser_evaluate` and `browser_file_upload`; with it off, no `web` tool exists (a plugin's MCP server is read
only while active, `mcpServersFor`).

The manifest's one `mcpServers` entry is `node ./mcp/relais.mjs`, not `playwright-mcp` itself. `relais.mjs` (one
file, no dependency) spawns `@playwright/mcp` over stdio and forwards the newline-delimited JSON-RPC both ways
with exactly two edits: the `tools/list` result drops the withheld names, and a `tools/call` naming one is
answered with a JSON-RPC error saying the tool is withheld by this instance, never forwarded. The withheld names
are a constant of the relay, one line each with its reason: arbitrary code in the page or the server
(`browser_run_code_unsafe`, `browser_evaluate`) and reading a local file into a page (`browser_file_upload`).
The three work on any engine, because the relay sits below the driver.

## Considered options

- A refusal in Adestia's drivers — rejected: the three drivers name MCP tools their own way, and a fourth would
  silently lack the guard.
- The engine's own deny flag — rejected: engine-specific and set in the operator's file; a mistyped name leaves
  the tool open without a word.
- `--caps` — rejected: it only adds capabilities; the three tools are core.
- Letting the tools through — rejected: `browser_evaluate` on a page the agent does not control is code the
  page's author can steer through prompt injection, and reading a page never needs it.

## Consequences

The relay is a denylist pinned to one version of `@playwright/mcp`, which is why AD-web-2 pins it and a test
fails when the pinned package lists a tool the relay's table has never seen: a bump is a decision.

## More information

Decision `AD-web-1`. Plugin page: `docs/systemes/plugins.md`.
