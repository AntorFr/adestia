---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-forms-1 — A `fields` entry is a list of typed columns plus a line codec

## Context and problem

The form of a block (AD-33) must be declared by the block, core or plugin, without a form
component per block.

## Decision

The `fields` of a block's `gallery` entry (core table or plugin manifest) is
`{ "columns": [{ "key", "kind": "text|number|date|link", "label", "required"? }], "line":
"label-value-caption | label-range | label-value | table" }`. `line` names one of four codecs
written once in the shell (`editor/blockform/`), one per existing line format; it is not a free
template, so no plugin invents a line format the reader does not parse. `label` is a string or an
`{en, fr}` pair. The contract accepts `link`, but no block declares it and the form draws it as a
plain text field. A `fields` with an unknown `line` is ignored (no **Edit data**), never an error.

## Considered options

- A per-block form component — rejected: a plugin block would get no form.
- A format string — rejected: a second grammar.

## Consequences

- A block needing a column kind the four cannot say reopens this decision.

## More information

Decision `AD-forms-1`. Need B-27, screen E-35.
