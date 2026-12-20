---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-ecrans-places-3 — `package.json` touches E-15 for its version, nothing for its metadata, every screen for the rest

## Decision

The root `package.json` is compared with its `<base>` version, field by field.

- Only `version` changed: **E-15** (the settings menu shows the version; the root `package.json`
  carries no `version` field, the menu reads `ADESTIA_VERSION` or the last `CHANGELOG.md` heading, so
  this rule guards the day the field exists).
- Only `scripts`, `description`, `repository`, `license`, `keywords`, `author`, `homepage`, `bugs`
  changed: no screen.
- Any other field (`dependencies`, `devDependencies`, `workspaces`, `overrides`, `engines`, `type`,
  `main`…) or an unknown field: every screen.
- A mix is the union.
