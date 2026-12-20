---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-niveaux-2 — A file touches the screens whose entry imports it, transitively

## Context and problem

The levels must play the screen tests of the screens a change can alter, and no others, from the
files changed between `{base}` and `HEAD`.

## Decision

`scripts/ecrans.json` maps each screen to its entries: `"E-10": { "entrees":
["packages/web/src/app/McpServers.tsx"] }` for the screens of the shell and, for the plugin screens
(loaded at runtime and imported by nothing), `"dossiers": ["plugins/todo/web/"]`. The tool resolves
imports statically (its own scanner on `.ts`, `.tsx`, `.js`; relative specifiers with the
`.js`→`.ts[x]` mapping; `@antorfr/*` mapped to the sources of `packages/*/src`, as
`tsconfig.base.json` does; CSS imports; dynamic `import()` with a literal) and, from the changed
files of `{base}..HEAD` (`git diff --name-only`, deleted files included, renamed files by both
names), keeps the screens whose entry reaches one of them, or whose `dossiers` contains one. The
rules all live in `scripts/niveaux.mjs`, which is the product's rule the chain asks to be inside
the command. A file reached by an entry or a `dossiers` (rule 2) touches those screens even if
rule 1 would call it off-screen; then the vitest setup, then rules 1 and 3.

1. **Declared off-screen**, touching no screen: `packages/server/src/**`, `packages/drivers/**`,
   `docs/**`, `*.md` at the root, `plugins/*/*.md`, `plugins/README.md`, `.agent/**`,
   `CHANGELOG.md`, `CLAUDE.md`, any `**/test/**` file that is not a screen test (an off-screen test
   cannot change a screen), and the places of AD-ecrans-places-2. Files under `packages/web/src`,
   `packages/content` and `packages/schemas` are never listed here: the import graph decides.
2. **Imported by an entry**: touches exactly those screens.
3. **Anything else** touches **every** screen: `packages/web/test/setup.ts` (the vitest setup, run
   before every test), `packages/web/src/app/main.tsx`, every file `App.tsx` imports directly that
   is not itself a screen entry (`useRoute.ts`, the theme: the shell mounts every screen, though
   only `App.tsx`, the entry of E-32, reaches them in the graph), the skins, the bench runtime,
   `vite.config.ts`, the lockfile, the scripts, and a file the resolver cannot place. In doubt,
   play. Paths with a place (AD-ecrans-places-1 to 6) are decided before the graph.

A changed screen-test file counts as touching the screens it declares (AD-niveaux-3).

## Considered options

- A hand-kept list of file→screen — rejected: it rots.
- Declaring screens in a header of each test file — rejected: the files are rewritten by the
  inventory work.
- Treating the server as touching the screens it feeds — rejected: a server-only change touches
  none; the epic's end plays everything.

## More information

`docs/systemes/outillage.md` (levels, screen map).
