---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-7 — Output goes to a dotted folder of the workspace, bounded

## Decision

`--output-dir` is `<workspace>/.adestia-web/` (workspace: `ADESTIA_WORKSPACE`, else the relay's working
directory). A segment starting with a dot is outside the workspace's content by rule (`files.ts`, `watch.ts`,
`stores.ts`), so the pages screen, the file API and the watcher never list it, while the agent's own file tools
read it. The relay creates the folder; `--output-max-size` (20 MiB) evicts the oldest files; the skill tells the
agent to read the saved page file rather than ask for another snapshot.

## Considered options

- A folder of the data directory — rejected: the agent's file tools do not reach it without extra grants.
- An undotted folder — rejected: it would show on the pages screen (E-3) as pages that are not pages.

## More information

Decision `AD-web-7`.
