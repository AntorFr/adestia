---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-6 — `--no-sandbox` only if measured necessary, and then written down

## Decision

The relay does not pass `--no-sandbox` by default; `SANS_SANDBOX` is `false` in `plugins/web/mcp/relais.mjs`.
If the sandbox cannot start as the `node` user (no user namespaces in the container's runtime), the relay passes
`--no-sandbox` and this record is amended in the same commit with the measurement (command, error) and the reason
it is acceptable: the container is the isolation boundary (non-root user, no profile, no cookie, the agent
already runs arbitrary shell commands in this pod, `--isolated`, the tools of AD-web-1 withheld). The flag is a
relay constant, not a setting.

**Measurement.** Not measured: the sandbox is to be measured on the image of a delivery tag, because the pods
have no Docker (owner's decision, 2026-11-20). Nothing is claimed either way.

## More information

Decision `AD-web-6`.
