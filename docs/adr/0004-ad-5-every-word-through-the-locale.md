---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-5 — Every word goes through the locale, skins included

## Context and problem

An `en` instance would greet in French if a skin kept its words to itself (`skins/nestor/skin.js`, `skins/dobby/skin.js`). B-8 wants no French on an `en` instance and no English on an `fr` one, outside the user's own content.

## Decision

The skin owns its words in both languages and the shell hands it the locale: an additional, optional input to the skin module (`SkinFactoryContext.locale`, `packages/web/src/app/skin.ts`), only for words. It is additive: a skin that ignores it works unchanged, including skins from `extensions.skinsDir` or `extensions.sources`. The bundled skins use it. A skin keeps its persona's register and voice (B-8, B-10).

## Considered options

- Leaving skin words out of the locale — rejected: an `en` instance greets in French.

## Consequences

Reversed if skins stop drawing text.

## More information

Decision `AD-5`. Page: `docs/systemes/socle.md`; the skins as files: `docs/systemes/plugins.md`.
