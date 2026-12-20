---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-6 — `i18n.ts` touches the screens that cite a changed sentence

## Decision

`packages/web/src/app/i18n.ts` is compared with its `<base>` version as a table: the entries of `FR`
and of the `en` table, read by a reader written on the `tokens` scanner of `scripts/niveaux.mjs`
(`key: value` pairs of string tokens, a value possibly on the next line); the rest of the file (code,
comments aside) must be identical. An entry added, removed or whose value changed makes its **key**
changed. A screen is touched when a file its entries (or `dossiers`) reach contains the key as a
string literal (either quote, escapes read).

A key no screen cites (a server or content message, a plugin sentence) touches every screen; so does
a change outside the entries. Only comments changed: no screen.

## Considered options

- Touching by locale — rejected: every screen test plays both locales through the harness.
