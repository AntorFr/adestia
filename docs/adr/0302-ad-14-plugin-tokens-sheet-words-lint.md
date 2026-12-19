---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-14 — Plugins read the shell's tokens by name, copy the sheet, keep one word table each, and are linted

## Context and problem

Ten plugin screens (E-22 to E-31) draw with the shell's look. Each plugin loads on its own and cannot
share code with the shell (AD-8).

## Decision

(a) **No second vocabulary.** A plugin stylesheet reads the shell's tokens by name. An alias is a
custom property whose whole value is `var(--<shell token>)`; none exists. A parameter that carries a
meaning (a type colour, a hue, a derived mix) is defined once in the sheet that uses it, from tokens or
hues, never from a literal. `plugins/test/css.test.js` (node:test, run by `npm run test:plugins`) holds
the rules (written in its header and in `docs/systemes/plugins/ecrans.md`): an undefined token, an
alias, a literal colour outside a `var()` fallback, `999px`, an `outline: none` without a ring all
fail. It reads the token list from `tokens.css`. A second test in the file compares its `CHECKED`
list to the `plugins/*/web/` folders, so a plugin added without its name fails.

(b) **The sheet is a copy, by classes.** The shared dialog reaches plugins as CSS classes and a
three-line behaviour contract (AD-4). Each plugin that opens a sheet carries its own ~30 lines of
behaviour (`web/sheet.js`; an effect in meals' React view). The two full-screen modes (the atelier's
bench mode, the scan camera) are not sheets: they keep their full screen and take the sheet's
behaviour contract and z-index family.

(c) **Words: one table per plugin, English keys.** The atelier, the parcours and the project-management
plugins each have a `web/words.js`; `t` is injected into the atelier's engine like `crumbs` and `href`.
Messages of `regles.js` / `convert.js` go to the CLI and MCP tools, not to the screen, and stay in
French; the agent prompts stay as written. `plugins/test/words.test.js` fails on a sentence a plugin
says without a French entry, an entry nobody says, and a *tu* form; its list of exceptions is empty.

(d) **Lint.** `eslint.config.js` covers `plugins/**/web/**/*.js` (browser globals; the `react-hooks`
rules apply, because journal, todo, listening-post and meals call hooks through `createElement`) and the
plugins' other `.mjs`/`.js` (node globals); the vendored `plugins/scan/web/decoder.js` (third-party,
448 KB) is ignored. `npm run lint` covers `plugins`. A finding is fixed, or turned off for the rule with
its reason beside it; no `eslint-disable` without a reason.

(e) In plugin sheets only `820px` is a breakpoint; 520, 560, 640, 720 and 900 px stay, because moving a
width changes the layout between phone and desktop. Plugin buttons, fields and empty states do not adopt
the charter's classes, except backs, exits and the sheet's close button.

## Considered options

- A lint plugin for CSS — rejected: a dependency for six rules a test states.
- A `data-adestia-sheet` helper shipped by the shell — rejected: a second contract (AD-8).
- Moving the copied aids (`address.js`, word tables) into a shared module — rejected (AD-8).

## More information

Decision `AD-14`. Reversed if the plugin contract grows a helper surface in `PluginApi`. Screens E-22 to
E-31: `docs/systemes/plugins/ecrans.md`.
