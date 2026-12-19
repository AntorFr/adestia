---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-synthese-1 — A core page type, not a view of the collection

## Context and problem

The project summary (B-synthese-1) is a typed, sortable, editable table of projects.

## Decision

A page typed `project-summary` is drawn by the core (`SyntheseLayout`, registered beside
`CollectionLayout` in `useContributions.ts`, so a plugin claiming the type would win as for
`collection`). The collection (`type: collection`, `of:`) is a grid of cards over one `type` with
one facet; a typed, sortable, editable table shares neither its drawing nor its query nor its
writes.

## Considered options

- A `view: table` of the collection — rejected: two meanings for one type.
- A plugin — rejected: the table needs nothing a plugin brings; the core reads the index and writes pages.

## Consequences

- Reversible: the type is read by nothing else.

## More information

Decision `AD-synthese-1`. Need B-synthese-1, journey P-synthese-1, screen E-synthese-1.
