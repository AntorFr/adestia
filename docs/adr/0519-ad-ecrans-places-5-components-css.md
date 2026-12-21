---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-5 — `components.css` touches the screens whose sources cite a changed class block

## Decision

Both versions are stripped of comments and split into rules (`selector { body }`, `@media` and
`@supports` one level deep, keyed by their condition). Identical after that: no screen. For every
rule added, removed or whose body changed, the class names of its selector give **blocks**
(`adestia-btn--danger` and `adestia-btn__icon` both give `adestia-btn`). A screen is touched when the
text of any file its entries reach (the files of `closure`, plus the files under its `dossiers`)
contains a block name. The match is on plain text, not parsed: a class built as
`` `adestia-btn--${kind}` `` still carries `adestia-btn`.

Every screen is touched by: a changed rule with no class in its selector (`:root`, `*`, an element),
an `@font-face`, `@keyframes` or any other at-rule, a rule that does not split, and a block cited by
no screen (a skin or a plugin may use it).
