---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-plugins-1 — Plugins have their own route and writer; the settings catalogue stays scalar

## Context and problem

The owner turns a plugin on or off from E-37. The browser may change exactly one thing about extensions.

## Decision

**Invariant.** The browser can change whether a plugin the instance already found is named in the list of
its kind. It cannot name a plugin the instance did not discover, add a source, or write any other key.
`extensions.sources`, `driver.command` and the secrets keep their frontier: the file, edited from the machine.

`GET /api/plugins` and `PUT /api/plugins/:id` (`routes/plugins.ts`) are not a `SETTINGS` entry: the catalogue
is scalar keys, and a list is not one. The body is `{ active: boolean, revision?: string }`. The route looks
`:id` up in the discovered plugins (`404` otherwise; `409` for `core`, always on), takes the list from its
manifest kind (`apps`, `features`, `tools`) and calls `setActivation(file, list, id, active, revision)` in
`settings-file.ts`: the same `readDocument` / revision / safe-write / `writability` round trip as
`applyChanges` (comments, layout and file mode kept; `409 stale` on a changed revision; `503` read-only;
`400` when `active` is not a boolean, `revision` not a string, or `extensions.<list>` is not a list). It adds or
removes that one entry of that one sequence, creating `extensions.<list>` when absent and leaving an empty
list rather than deleting the key. The route is mounted only when the server has a `configPath`, like
`registerSettings`.

**Why the frontier holds.** Turning on a plugin runs code the owner already put on the instance (image,
plugins folder, or a source already in the file); installing stays out.

**Accepted risk (decided by the owner).** `PUT /api/plugins/:id` is open to whoever reaches the port
(`auth.mode: none`) or to any OIDC account; no administrator role gates it. Without authentication, anyone who
reaches the machine can already get code run, directly or through the agent. With OIDC, Adestia has no notion
of administrator, which amounts to assuming all its users are trusted. Reopen this if an administrator role
arrives, or if an instance becomes reachable beyond people the owner trusts.

## Considered options

- A catalogue `list` kind — rejected: it opens generic list writes.
- A second state file for overrides — rejected: `adestia.config.yaml` stays the only source of truth, as for
  E-14.

## More information

Decision `AD-plugins-1`. Screen E-37, journey P-plugins-1, needs B-plugins-1 to B-plugins-4.
