---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-32 — Containers: `section`, `columns` and `col`, nested by fence length

## Context and problem

A page needs structure — titled groups that fold, columns side by side — and a page without
them must read and save exactly as before (B-28, B-31).

## Decision

The vocabulary (`packages/content/src/vocabulary.ts`) has a `container` content kind:
`section{title, ico, closed=fold}` holds blocks and columns; `columns` holds two or three `col`;
a `col` holds blocks. A container is written with a longer fence than its children
(`::::columns` around `:::col`). Depth is bounded: a column holds no section or columns, a
section holds no section. `w` and `row` keep their rules at page level and in a section; in a
`col` blocks stack at the column's width and `w` is ignored, kept in the file. `closed=fold` is
the saved initial state; the reader's fold toggle is local to the screen, writes nothing and
works on a read-only page. The reader renders containers recursively; the editor drops into
them (AD-34, AD-structure-1).

The grammar fork `micromark-extension-directive` nests directives, and the serialiser writes
each container's fence from its depth, so a column holding only a paragraph closes with `:::`
and one holding blocks with `::::`: canonical and deterministic. The validator judges by the
parent chain, keeps the text of what it refuses and reports four codes: `container-depth`,
`columns-count`, `columns-content`, `col-outside-columns`. A page without containers parses and
serialises as before (B-31): `packages/content/test/fixtures/corpus/` pins what is written back
byte for byte — the source when already canonical, otherwise the `.out` file beside it (CRLF,
unquoted attributes, a trailing blank line normalised) — with the reader's DOM as a `.html`
snapshot.

## Considered options

- A markdown table or raw HTML for layout — rejected: the editor cannot move blocks in it.
- A free grid with coordinates — rejected: not the page of a document.
- A layout stored in the frontmatter — rejected: a block would live in two places.

## Consequences

- Reversed if the fork cannot nest directives without breaking existing pages; it can.

## More information

Decision `AD-32`. Needs B-28, B-31; journey P-19; grammar in `docs/systemes/pages/grammaire.md`.
