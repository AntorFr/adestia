---
status: accepted
date: 2027-01-01
decision-makers: mandataire (adestia-avancement-tests)
---

# AD-avancement-3 — `{faits}` leaves finished files out of the suite; the steps always replay

## Context and problem

The next attempt on the same commit must not replay the files a cut attempt finished. The chain gives
their list as a path, `{faits}`, and adds their results to the verdict itself.

## Decision

`commande: scripts/suite-attestee.sh --faits {faits}` and
`fiche: npm ci && node scripts/niveaux.mjs fiche {base} --faits {faits}`, which hands the option to the
suite. The list holds one path per line. An absent option, a missing file or an empty list leaves
nothing out; a name that is no file of the suite is ignored. vitest gets one `--exclude` per listed
file of `packages/`, beside those of `ADESTIA_EXCLURE_ECRANS`, and `--passWithNoTests` when the list
names at least one; the pool of AD-avancement-2 drops the others.
Left out is not skipped: no case is written for such a file.

The **steps** (install, install-web, typecheck, lint, build, boot) replay at every attempt, even when no file is
left: the progress report does not hold them, so a red typecheck of the cut attempt would otherwise be
forgotten, and a proof cut before the boot would be green without it. A replay with nothing left
writes `resultats.xml` with the steps alone.

`local:`, `ecrans:`, `rejouer:` and `jouer:` take no `{faits}`: the chain names their files.
`tests.outillage` lists `scripts/avancement.mjs` and `scripts/avancement-vitest.mjs`.

## Considered options

- Playing nothing and writing `1..0` when every file is done — rejected: the steps above.

## Consequences

- Good: a replay costs its steps and the files left.
- Bad: a cut proof pays typecheck, lint, build and boot again, a few minutes.

## More information

AD-avancement-1, AD-avancement-2; AD-niveaux-1 (`ADESTIA_EXCLURE_ECRANS`).
