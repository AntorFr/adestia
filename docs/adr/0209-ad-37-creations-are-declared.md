---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-37 — Creations are declared, by the core and by each plugin's manifest

## Context and problem

The user discovers what can be created from a **+** button on the home and in a folder (B-32),
and a plugin that is enabled must appear there without any change to the core (B-34).

## Decision

What the user can create is a list of declarations (`docs/systemes/pages/donnees.md`, Creations):
the core's in a table of the web package, each plugin's in a `creations` key of its manifest,
validated in `packages/schemas`, read by the shell from the manifests of **enabled** plugins only,
as `templates` and `gallery` are. `app/creations.ts` merges and scopes them; E-38 draws them from
that one list, behind the always-present **+** and as buttons in the empty states. A button
creates the page itself, never by a sentence for the agent: it opens E-36 on a template or, for
the core only, makes a folder. No plugin code runs at the click. The official plugins are
reviewed one by one: `project-management`, `journal` and `todo` declare a creation, the eight
others none.

The core side: `app/creations.ts` scopes by place and `writableFolders`, `app/CreateEntry.tsx`
draws the **+** and the buttons, `app/ui/NameSheet.tsx` is the shared name sheet. The plugin
side: the `creations` key is validated by `parsePluginManifest` (a malformed list, or
`{folder: true}`, refuses the plugin), copied by `packages/server/src/extensions.ts` and
`packages/web/src/plugins/loader.ts` for enabled plugins only; the `template` action opens E-36
on the creation's own template, with the **Folder** field from the home.

## Considered options

- A hard-coded list in the home — rejected: a plugin would need a core change.
- A plugin-supplied component per button — rejected: runtime code on the home, no design-system check.
- An action that fills the composer with a sentence for the agent — rejected: a line creates, it does not ask.
- Deriving the buttons from `gallery` alone — rejected.

## Consequences

- A creation that neither a folder nor a template can make needs a new action, by its own change.

## More information

Decision `AD-37`. Needs B-32, B-34; journey P-21; screen E-38.
