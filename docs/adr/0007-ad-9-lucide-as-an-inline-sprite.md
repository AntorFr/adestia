---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-9 — Lucide as an inline sprite, vendored

## Context and problem

The shell and its plugins need one icon set that works offline, behind a strict CSP and under a base path.

## Decision

The icons are Lucide (ISC), the subset the screens use, vendored in `packages/web/src/app/icons.ts` as path data and mounted once at boot as a hidden `<svg>` sprite. Any markup of the page, the shell's React or a plugin's vanilla JavaScript, draws one with `<svg class="adestia-icon"><use href="#adestia-i-<name>"/></svg>`. No runtime dependency, no file to fetch. The data is copied from the `lucide-static` package, its licence in the header of the file.

## Considered options

- `lucide-react` — rejected: React only, and plugins are not React.
- An external `icons.svg` — rejected: `<use>` of an external file is subject to the base path and the cache, and fails offline the first time.
- A CDN — rejected.

## Consequences

Reversed if the subset grows past a hundred icons: a build-time sprite from `lucide-static` then.

## More information

Decision `AD-9`. Page: `docs/systemes/socle.md`; charter: `docs/charte.md`.
