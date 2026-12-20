---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-etat-projet-2 — Milestones and risks are list lines; progress has no data

## Context and problem

The status page (B-29, B-30) has three project blocks: progress derived from sub-pages,
milestones, risks.

## Decision

`milestones` and `risks` keep AD-33's posture: a line per row, a form over the lines, **Raw** for
what the form cannot read. `milestones`: `- Label: 2026-11-20` or `- Label: 2026-11-20 — done`
(the date reads as the `timeline`'s written milestone, so one block can be pasted into the
other). `risks`: `- Label: High — Marc`, level `High|Medium|Low` (read whatever the case,
written capitalised), owner optional after ` — `. Both are drawn in the order written; nothing
sorts the author's list. `progress` has no body: it is read from the sub-pages (`finished` of
each), so it has attributes (`depth`, `view`) and no **Edit data**.

## Considered options

- A status column per milestone — rejected: derived from date and `done` (next = the first undone, late = undone and past).
- Sorting risks by level — rejected: a second order the author cannot change.

## Consequences

- A risk score or a date on a risk would reopen it.

## More information

Decision `AD-etat-projet-2`. Needs B-29, B-30, journey P-20, screen E-31 (plugins).
