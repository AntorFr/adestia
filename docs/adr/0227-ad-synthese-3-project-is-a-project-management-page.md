---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-synthese-3 — A project is a page typed `project-management`

## Context and problem

The summary lists "projects"; the word must name one kind of page (B-synthese-1).

## Decision

The only page type that carries `project-status`, `start`, `due`, and the one `:::subproject`,
`progress` and `timeline` read, is `project-management`. The `projet` of `todo` is a field of a
task naming a project, not a page. Members are the index entries of that type (`entry.fields`,
already in the shell: no server route, no index change). Scope: `children` and `subtree` use
`under()` of `editor/listing.ts` on the summary page's folder, as the `progress` block does;
`space` takes all of them; the summary page is never a row.

## Consequences

- Reversible: a second type is one more `==` in the filter.

## More information

Decision `AD-synthese-3`. Need B-synthese-1, screen E-synthese-1.
