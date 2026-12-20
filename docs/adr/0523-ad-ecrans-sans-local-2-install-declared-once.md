---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-sans-local-2 — The install is declared, once per extraction

## Decision

`.sdlc.yaml` `tests:` declares `installation: npm ci`; `ecrans:` is `node scripts/niveaux.mjs ecrans
{base}` and `rejouer:` is `scripts/rejouer.sh {tests}`, with no `npm ci &&` in front: the chain plays
`installation:` once, before them, and a registry failure there is a transient failure it retries,
not a send-back. `fiche:`, `commande:` and `local:` install themselves; `ecrans_liste:` needs no
install. `rejouer.sh` needs `node_modules` and says so in its header: it is self-contained *after*
`installation:`. `CLAUDE.md` (the levels table and the paragraph under it) and the README say the
same.

## Considered options

- `fichiers:` — not declared: `jouer-ecrans` replays the whole run when it cannot tell the file of a
  red.

## More information

AD-ecrans-sans-local-1; `docs/systemes/outillage.md`.
