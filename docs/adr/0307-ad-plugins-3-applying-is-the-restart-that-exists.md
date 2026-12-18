---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-plugins-3 — Applying is the restart that exists

## Context and problem

Plugins are discovered, set up and mounted at boot (`start.ts`: `discoverExtensions`, `runSetups`,
`mountPluginApis`, the manifest merge), and a plugin's vocabulary, MCP servers and skills are all registered
there.

## Decision

No in-place reload exists; it would touch six modules for a rare action. A change therefore applies after a
restart, through `POST /api/restart` and the E-14 components (`RestartBar`, `useRestart`) reused as they are:
refused while turns run, `force`, "Coming back…". The criterion "after application the app appears" is proved
through a real restart of a booted instance (the launcher loop), not a mocked one.

**Dimensions.** *Security*: AD-plugins-1; `id` is matched against the discovered set, never interpolated; YAML
is written through the document API only. *Failure*: a plugin that fails at the next boot is refused and listed on
E-19 and E-37, the instance still boots; the owner switches it off from E-37. *Concurrency*: a revision check;
two tabs get `409 stale`. *Observability*: the page is the check, with the launcher's restart log line. *Data*:
no migration, no new store. *i18n*: new strings in `i18n.ts`, English and French.

## More information

Decision `AD-plugins-3`. Screen E-37, need B-plugins-3, journey P-plugins-1.
