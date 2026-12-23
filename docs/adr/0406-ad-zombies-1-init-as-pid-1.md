---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-zombies-1 — The container's PID 1 is an init that reaps orphans

## Context and problem

The image's PID 1 is node, which does not `wait()` on adopted children. The relay of the `web`
tool kills Chrome's process group, but the killed `chrome-headless-shell` processes whose parent
already died are re-parented to PID 1 and stay zombies (3 to 4 table entries per web read, against
a per-pod limit of 38 166), cleared only by a restart.

## Decision

The `Dockerfile` installs Debian's `tini` (same `apt-get` layer as `git`, no pinned version) and
the entrypoint is `["tini", "--", "node", "packages/server/bin/adestia.js"]`. tini forwards
`SIGTERM` and `SIGINT` to the server, which keeps its own graceful shutdown and restart loop,
exits with the server's exit code and reaps every orphan. The relay is unchanged: it prevents
live Chromes, the init collects the dead ones.

## Considered options

- `docker run --init` or compose `init: true` — rejected: depends on every operator's runtime and
  on manifests this repository does not own.
- Reaping in node — rejected: no `waitpid` loop without a native addon.
- `--subreaper` flags — rejected: tini is PID 1, nothing to adopt in between.

## Confirmation

A test reads the `Dockerfile` (`tini` installed, entrypoint starting with it and ending with the
server script). A test with real processes runs `tini -s -- <node script>`, kills children with
their parent gone and checks no `Z` entry remains in `/proc`, and that `SIGTERM` reaches the
script's handler with its own exit code; it fails, never skips, when `tini` is absent.

## More information

Decision `AD-zombies-1`. Journey P-14; page `docs/systemes/instance.md`.
