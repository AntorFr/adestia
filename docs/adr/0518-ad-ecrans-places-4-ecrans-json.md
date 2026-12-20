---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-4 — `scripts/ecrans.json` touches the screens whose entries or tests it changes

## Decision

The map is compared with its `<base>` version:

- a screen whose `entrees` or `dossiers` differ, an added or removed screen: that screen;
- a screen-test line whose screens differ: the union of the old and the new list;
- a test added or removed: its screens (`toujours` is every screen);
- the `_` comment key is ignored;
- an unparsable map, either side: every screen.
