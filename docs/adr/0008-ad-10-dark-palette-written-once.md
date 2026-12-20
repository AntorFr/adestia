---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-10 — The dark palette is written once, with light-dark()

## Context and problem

The media query and the `data-theme` attribute cannot share one selector list, so a duplicated dark block drifts.

## Decision

Each colour token of the base palette is one declaration, `light-dark(<light>, <dark>)`, and `color-scheme` (`light dark`, or forced by `data-theme`) picks. No JavaScript.

## Considered options

- A script that always writes `data-theme` — rejected: a first paint in the wrong theme.
- A CSS preprocessor — rejected: a build step for one file.

## Consequences

Reversed if the supported browsers (the service worker's audience: current evergreen) lose `light-dark()`.

## More information

Decision `AD-10`. Page: `docs/systemes/socle.md`; charter: `docs/charte.md`.
