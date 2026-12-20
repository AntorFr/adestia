---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-3 — Captures without docker

## Context and problem

Every screen is captured in light and dark, at desk and phone width, for a chosen skin, on
machines that have no docker (B-3).

## Decision

The bench's Playwright is resolved from the environment (the runner image ships Playwright 1.63
and Chromium under `/opt/ms-playwright`, global npm root), against the local launcher (AD-2);
`bench/run.sh` with docker serves the machines that have it.

- `node bench/sweep.mjs [--skin <id>] [--locale en|fr] [--out <dir>] [--only E-n]` starts, for each
  seed it needs, the launcher as a child process, and drives Chromium from the environment:
  Playwright is imported from the global npm root (`npm root -g`), never from the repository.
- It captures each screen at 1440×900 and at a 390×844 touch viewport, in `light` and `dark`, to
  `<out>/<skin>/<E-n>-<name>-<theme>-<viewport>.png` (default `<out>` is `bench/shots-sweep`,
  ignored by git).
- A screen table in the script lists, per `E-n`, the route, the gesture that opens it and the
  **selector that proves it is that screen**. A capture whose selector is absent, or that shows
  `.adestia-gate__card--fatal` or a loading state, fails the sweep and names the screen.
- The capture of one screen lives in `bench/lib/capture.mjs`, a module of its own because
  `bench/sweep.mjs` runs its sweep as soon as it is imported. Every wait for the chat shell, the
  phone's shell screen or the screen's proof selector lasts `APPEAR_MS` (60 s); under `--skin` on a
  screen that has the shell, so do the waits for `html[data-skin]` and the skin's stylesheets (then
  up to 5 s for the module's brand, never a failure). A capture whose wait ran out is retried once
  in a fresh context. Only that timeout is retried: a loading or fatal screen, a capture file under
  500 bytes, or a timeout in a gesture's own wait (editor, composer, click, service-worker cache,
  `page.goto`) fails at once. After a second timeout the screen's remaining captures are counted as
  failures (`FAIL … not tried`). The sweep exits non-zero on any failure and prints a count.
- `bench/run.sh` and `bench/bench.mjs` import Playwright from `/usr/lib/node_modules` and fall
  back to the global root; the scenarios run unchanged.

## Considered options

- Playwright as a devDependency — rejected: its browser revision would not match the installed
  one, and it downloads browsers on every developer machine.

## Consequences

- Good: 124 captures (31 screens × 2 themes × desk and phone) with no docker.
- Bad: reversed if the runner image stops shipping Playwright.

## More information

`docs/systemes/outillage.md` (sweep, seeds). Need B-3.
