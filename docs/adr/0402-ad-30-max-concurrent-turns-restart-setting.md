---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-30 — `maxConcurrentTurns` is a restart setting

## Context and problem

The owner sets how many turns run at once (B-21). The limiter is built once, in `buildDesk`.

## Decision

`maxConcurrentTurns` is a field of `SETTING_GROUPS` (`packages/schemas/src/settings.ts`): a
`number`, `min: 1`, `max: 16`, `fallback: 3`, `applies: 'restart'`, path `['maxConcurrentTurns']`
(top level of the config file). It sits in a group of its own, `id: 'turns'`, label "Turns", lede
"How many conversations the agent may work on at once. Each running turn holds an engine
process, roughly 300 MB."; the field is "Simultaneous turns", help "Past this number a new turn
is refused with a 429 and the chat says why. Raise it only if the instance has the memory.",
unit "turns". The `fr` lines live in `app/i18n.ts`. The maximum of 16 follows the memory sizing
in `README.md` and is a guard, not a measure. `settings-file.ts` refuses a non-integer, a value
below `min` or above `max` ("<key> must be a whole number / at least 1 / at most 16"), which is
the message the screen shows for 0 and 17; `config.ts` keeps its own integer check so a
hand-edited file stays guarded.

## Considered options

- Apply live by resizing `TurnLimiter` — rejected: a second code path for one field.

## More information

Decision `AD-30`. Screen E-14, journey P-10; page `docs/systemes/instance.md`.
