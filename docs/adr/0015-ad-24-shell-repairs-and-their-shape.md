---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-24 (shell) — The shell's repairs and the shape of each

## Context and problem

Reading the shell found defects whose cure is small. The number `AD-24` is shared with the plugins decision (`docs/adr/0303-ad-24-plugins-sheets-words-drawing-marks.md`); this file is the shell one.

## Decision

- **MCP counts (E-9 against E-10).** The Settings tile counts the listed servers once; the driver's health only says how many of those need attention (a health entry whose name is not listed is not counted). E-10 is the truth the tile points to.
- **Token field.** `CataloguePopin.tsx` keeps `type="password"` and `autoComplete="off"`, pinned by a test; `"new-password"` is not chosen, a password manager reads it as an invitation to generate one.
- **E-19 and a refused manifest.** A refused extension's reason with no `code` is drawn as the server wrote it. `say()` recognises the lead `Invalid plugin manifest` / `Invalid skin manifest` and says it through `t()`; the field lines of `ManifestError` stay English, the author's data (translating them would need a table keyed by validator sentences).
- **`CataloguePopin.refresh()`** catches and shows what is thrown after the request, as `removeCatalogue` does.
- **`.adestia-icon--spin`** is declared once in `app/styles/icons.css`, with one `@keyframes`.
- **Nestor's arrow** is an inline SVG in `currentColor` (the sprite's `arrow-up` shape) in the same 32 px disc; skins stay declarations.
- **Skippy's console band** keeps one line on a phone: the cells that can go are hidden by the skin, the mark and the first status remain.
- **E-14 switch** stays on the title's line (no wrap on `.adestia-config__head`, the label shrinks).

## Considered options

- Translating the validator's field lines — rejected: a keyed table of sentences for author data.

## Consequences

Each repair has a test written first, or a bench scenario for what is only seen; E-20 was read under the four skins and two languages and needs nothing.

## More information

Decision `AD-24` (shell). Page: `docs/systemes/socle.md`; the shell in the bench: `docs/systemes/outillage.md`.
