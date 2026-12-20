---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-4 — The charter extends the inherited livery

## Context and problem

The shell and its plugins need one look, and a plugin imports no shell code. The base palette is the one inherited in `tokens.css`.

## Decision

Failing contrasts are fixed by lightness only, or by a `*-text` twin token. The dark palette is written once (AD-10); there is one type scale and one radius set; icons are Lucide, bundled (AD-9). Shared components are first CSS classes of the shell, so vanilla-JavaScript plugins can use them, with thin React wrappers in the shell. The tokens and a small documented set of those classes (button, sheet, empty state, field) are part of the plugin contract, additive and versionless as the tokens are. The `plugin-author` skill (`skills/plugin-author`) documents them.

## Considered options

- A new palette — rejected: two products under one name.
- CSS-in-JS or a third-party component library — rejected: a new dependency for what classes do.

## Consequences

Reversed if a measured contrast cannot reach AA by lightness or a twin token. The charter is `docs/charte.md`.

## More information

Decision `AD-4`. Page: `docs/systemes/socle.md`.
