---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-plugins-2 — The payload says what is found, what is loaded and what the file wants

## Context and problem

E-37 shows every plugin found, whether it runs, and whether the file asks for something else. The frontend
payload of `/api/instance` lists only active plugins, so it cannot serve.

## Decision

`GET /api/plugins` returns `{ plugins: [...], refused: [...], file, writable, readOnlyReason?, revision,
pluginsDir }`. Per found plugin: `id`, `kind`, `description`, `version?`, `origin` (`{ kind: 'folder' }` or
`{ kind: 'source', name }`), `loaded` (the `active` of discovery, the boot-time answer), `wanted` (from the
file: the id is in the list of its kind; `core` always true), `problems` (the degraded `DiscoveryProblem`s of
that id). `refused` holds every `DiscoveryProblem` with no `severity` or `refused`: id, reason, `code`/`params`,
including the loser of a duplicate id, whose row is the problem, not a plugin. `DiscoveredPlugin` carries
`origin`, set by `discoverPlugins` from the root it came from. `wanted` is read from the file, not from the
loaded config, for the reason `routes/settings.ts` gives; a file that does not parse gives `wanted = loaded` and
the read-only reason. Types live in `packages/schemas` (`PluginsPayload`); the web reads them with the
`request` helper.

## More information

Decision `AD-plugins-2`. Screen E-37: `docs/systemes/plugins/ecrans.md`.
