---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-8 — Plugin helpers stay copied

## Context and problem

A plugin loads from its own folder or from another repository and imports no shell code. Several
plugins carry the same small helpers: `address.js` (journal, voyages, atelier) and the per-plugin
word tables (`WORDS` / `FR`).

## Decision

Those helpers stay copies, one per plugin. A plugin is self-contained; a shared helper module would
be a second contract between the shell and every plugin. AD-8 is about JavaScript helpers: the
shell's tokens and component classes (AD-4) are CSS the plugin reads by name, not code it imports.

## Considered options

- A shared plugin helper module — rejected: a second contract, and a plugin from another repository
  could not rely on it.

## Consequences

Reversed if the plugin contract grows a helper surface in `PluginApi`.

## More information

Decision `AD-8`. Contract: `docs/systemes/plugins/extensions.md`; page `docs/systemes/plugins.md`.
