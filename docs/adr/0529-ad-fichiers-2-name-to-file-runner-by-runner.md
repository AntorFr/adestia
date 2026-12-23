---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-fichiers-2 — How a name comes down to its file, runner by runner

## Decision

The reports carry: for **vitest** (`packages/*/test`), `classname` is the file's repository path and
`name` is `<describe> > … > <test>`; for **node --test** (plugins, `plugins/web/test-navigateur`, the
bench guards), `classname` is the constant `test` and `name` the test's own title, so the file is in
no attribute; **steps** (`etape > install`, `etape > vitest`, …) are not tests of a file.

Each argument, after removing one pair of surrounding quotes, is split on its first ` > ` as
`scripts/rejouer-plan.mjs` `parse` does (a first segment ending in a test-file extension, `etape` or
`test` is a classname; otherwise the whole argument is a bare name):

1. classname **a path**: one line with that path if it is a test file (AD-fichiers-1), else nothing;
   the title is not checked against the file.
2. classname **`etape`**: nothing.
3. classname **`test`**, or a **bare name**: the title is the last ` > ` segment. The files that hold
   it are the test files (all kinds for a bare name; only the node --test kinds for `test`) whose
   source has a string literal equal to the title (quoted string or template without substitution,
   compared on its decoded value), or a template with substitutions whose fixed parts match the title
   in order (each `${…}` standing for one or more characters). A template with substitutions counts
   only as a title: right after `(` where the word before is `test`, `it`, `describe`, `suite`,
   `skip`, `only`, `todo` or `concurrent`, or after the `)(` of a call whose result is called again
   (`it.each(rows)(`); it needs a non-empty fixed part, a single space being enough. Any other
   template is ignored. One line per file holding it. The literals are read by the tokenizer of
   `niveaux.mjs` (exported), never by loading the file.

*Several files for one name*: every file, one line each. In doubt, in — the rule of the socle.

## Rejected

Adding the file to the node --test names (a `classname` per file in `suite-rapport.mjs`): it renames
every plugin and guard test in every report. Loading the test files to list their titles: it needs
`node_modules` and the build. Substring search as `rejouer-plan.mjs` `holding` does: a short title
matches inside any longer string. A mode of `niveaux.mjs`: it already carries five modes.

## More information

AD-fichiers-1; AD-socle-1.
