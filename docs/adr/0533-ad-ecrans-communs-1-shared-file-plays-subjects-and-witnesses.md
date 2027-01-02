---
status: accepted
date: 2027-01-01
decision-makers: Monsieur (the rule and its accepted loss), mandataire (adestia-tests-ecrans-communs)
---

# AD-ecrans-communs-1 — In the socle, a shared file plays its own tests and one witness per screen

## Context and problem

Rule 2 of AD-socle-1 gave the socle every screen test `--liste ecrans` plays. A file shared by nearly
all screens (the shell, its styles, the shared components) therefore replayed every screen test at each
step of the work. Over a month (358 sets, 128 h), 181 sets took at least 80 % of the screen tests, and 4
held a red caused by the work.

## Decision

The socle decides screen tests **file by file**, then takes the union. For one changed file, `calcul`
gives the screens it touches and `niveau('ecrans', …)` the screen tests it chooses, as before. That
choice is **reduced** when all three hold:

1. the file is declared shared in `communs` of `scripts/ecrans.json` (AD-ecrans-communs-2) and exists
   in the tree;
2. its choice holds at least 80 % of the screen tests the suite plays (`PRESQUE_TOUS`, a constant of
   `scripts/niveaux.mjs`): below, the change concerns a few screens, whose tests are all played;
3. no place answered « every screen » because it could not read or attribute the change (a base version
   absent, a rule without class, a sentence nobody cites…). A place says so beside its set of screens;
   the size of the set does not tell a doubt from a real reach.

The reduced choice is the union of:

- the tests declared as the subject of its group (`communs.<group>.tests`);
- the witness (`temoins`) of each touched screen; a touched screen that has tests and no valid witness
  keeps all its tests;
- all the tests of a screen that names the file among its `entrees` (a file can be shared and be the
  file of a page);
- every screen test absent from the map.

A `toujours` test is in it only as a subject. Everything else is unchanged: a page's file plays the
tests of its page, a changed screen test, the harness, the bench, a file neither `communs` nor any
rule places, and any doubt play what they played. To be declared in `communs` is to be placed, for the
socle: `tokens.css` or `frame.css`, which nothing else places, are known files there, not doubts. Without `communs`, the socle is what it was.

Only `--socle` reads this rule. The levels `ecrans` and `fiche`, `--lister` and `--liste ecrans` keep
every screen test of the touched screens; `fiche` (a feature outside an epic, a correction) and the
suite (the end of an epic) are where a regression far from the change shows, before `main`. Monsieur
accepted on 2027-01-01 that some screen regressions of an epic's slice show only at the end of the epic.

## Considered options

- Reducing the level `ecrans` as well — rejected: the decision covers the socle only.
- Deducing the shared files from the graph alone (« reached by nearly all ») — rejected: the styles and
  the entry file are placed by nothing, so a deduction would take a doubt for a shared file.
- Always reducing a declared file, without the threshold — rejected: a sentence used by one screen
  would play that screen's witness instead of its tests.
- `packages/schemas` and `packages/content` as shared files — rejected: contracts and grammar are not
  the frame; they play what they played.

## More information

`docs/systemes/outillage.md` (the socle); AD-socle-1 (rule 2, which this refines), AD-niveaux-2.
