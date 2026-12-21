---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-43 — The agent writes folder settings through the same route, as a shell tool

## Context and problem

The agent has no page route to put a folder's settings in, and writing `.folder.md` with its
file tools would skip validation and the revision rule.

## Decision

The shell tool `folder_settings` (`get` / `set`) sits beside `find_pages`. `get` answers the
settings and their `revision`. `set` is a merge, not the route's whole-body write: only the keys
passed change, the others stay, a key given as an empty string is removed; the result goes
through the same `writeFolderSettings` as the route, so the rules of AD-40 (no body, valid keys,
a `page` that exists) are enforced by one code path for the screen and the agent. The tool is an
in-process handler that receives the user of the turn (`ShellToolContext`), so the inbound MCP
carries it like the other tools. The skills tell the agent to use it.

## Considered options

- Telling the agent to write `.folder.md` with its file tools — rejected: validation skipped, revision rule bypassed, and it works only where the agent shares the disk.

## Consequences

- An instance whose agent cannot reach the tools falls back to AD-44's steps by hand.

## More information

Decision `AD-43`. Need B-41, journeys P-22, P-24; tools in `docs/systemes/instance/mcp.md`.
