---
status: accepted
date: 2026-12-17
decision-makers: mandataire (adestia-docs-regime)
---

# The documentation is one page per subsystem, in the present tense, every decision an ADR

## Context and problem

The product's documentation is read by agents that have only it and the code. It is kept in
six subsystem pages declared in `.sdlc.yaml` (`sous_systemes`), each under a ceiling in bytes
(`docs.plafonds_octets`). A reader looks for a need, a journey, a screen, an entity or a
decision by its identifier (`B-n`, `P-n`, `E-n`, `AD-n`) and finds it in exactly one page.

## Considered options

- **One page per subsystem, cut by what a plan changes** — `socle` (the product as a whole),
  `chat`, `pages`, `plugins`, `instance`, `outillage`. Chosen.
- One page per kind of document (needs, journeys, screens, data) — rejected: every feature
  touches every page, and each page outgrows any ceiling.
- One page per package (`content`, `drivers`, `schemas`, `server`, `web`) — rejected: a
  journey crosses every package, and the reader of a need does not know the package.
- A `shell` subsystem beside `socle` — rejected: navigation, roles and states hold for every
  screen; the charter, `docs/charte.md`, is the product's.

## Decision

| Subsystem | Page | Holds |
|---|---|---|
| `socle` | `docs/systemes/socle.md` | who the product is for, its principles and tech stack, the needs and journeys of no single subsystem, navigation, roles × screens, the states every screen shares; subpages `socle/donnees.md` (where data lives, files on disk, rights, robustness) and `socle/qualite.md` (the refactoring register) |
| `chat` | `docs/systemes/chat.md` | conversations, turns, the chat screens and entities; subpage `chat/moteurs.md` (the driver contract and the engines) |
| `pages` | `docs/systemes/pages.md` | pages, blocks, folders, templates, collections, the project summary; subpages `pages/ecrans.md`, `pages/grammaire.md` (the markdown grammar and directives), `pages/donnees.md` |
| `plugins` | `docs/systemes/plugins.md` | plugins, catalogue, plugin settings, skins as files, the web plugin; subpages `plugins/extensions.md` (the extension system contract), `plugins/ecrans.md` |
| `instance` | `docs/systemes/instance.md` | install, configuration, settings screens, access and sign-in, version, schedule; subpages `instance/mcp.md` (MCP in and out, shell tools), `instance/instructions.md` (instructions, workspace, memory stores) |
| `outillage` | `docs/systemes/outillage.md` | test levels, the attested suite, screen tests and their inventory (`outillage/tests-ecran/`), bench, seeds and sweep |

Every decision `AD-n` is one file `docs/adr/NNNN-<title>.md`, its identifier in the title, and
one index line in the page of its subsystem. Numbers are taken by subsystem: `0001`–`0099`
`socle`, `0100`–`0199` `chat`, `0200`–`0299` `pages`, `0300`–`0399` `plugins`, `0400`–`0499`
`instance`, `0500`–`0599` `outillage`. A decision that no longer binds the repository keeps its
file with `status: retired` and its index line. `ARCHITECTURE.md` holds the overview, the map,
the invariants, the boundaries, the cross-cutting concerns and the index of the subsystem pages.

## Consequences

- Good: a feature names its subsystems and reads only their pages; a page at its ceiling is
  split, never raised by whoever assembles a feature.
- Good: no page carries history: the past is in `git log`, `CHANGELOG.md` and the releases.
- Bad: a decision touching two subsystems is indexed in the page of the one it binds most;
  the other page names it.

## Confirmation

Judged as subject to the docs regime, the repository shows no mark: no page over its ceiling,
no `.md` under `docs/` outside `adr/`, `maquettes/`, `guides/`, `charte*` and `systemes/`, no
ADR without its index line, no subsystem a plan names that `.sdlc.yaml` does not declare.

## More information

Decision `AD-regime-1` of the feature `adestia-docs-regime`.
