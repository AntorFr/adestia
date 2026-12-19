---
status: accepted
date: 2026-12-19
decision-makers: mandataire (adestia-docs-regime)
---

# AD-fichiers-3 — Declared with its tooling, described beside the other keys

## Decision

`tests.outillage` lists `scripts/tests-fichiers.mjs`, so the chain reads it from `origin/main` like the
other selection scripts. The key is described where the other `tests:` keys are: a comment above
`fichiers:` in `.sdlc.yaml`, a paragraph of `README.md` beside the socle's, and the list of commands
in `CLAUDE.md`. The guard `bench/tests/tests-fichiers-besoin.test.mjs` (`node --test`, not played by
the suite, as the other `*-besoin` guards) runs the command in a fresh `git worktree` of `HEAD` with no
`node_modules` and checks one right line for a vitest name, a bench node --test name and a plugins
node --test name, each file a member of `fichiersJoues()`; nothing for `etape > vitest` and for a
classname path that is not a played file; a template title comes down to its file; a title held by two
files gives two lines; zero arguments give nothing and exit 0; `.sdlc.yaml` declares `fichiers:` with
`{tests}` and lists the script in `outillage:`.

## More information

AD-fichiers-1, AD-fichiers-2; AD-socle-3.
