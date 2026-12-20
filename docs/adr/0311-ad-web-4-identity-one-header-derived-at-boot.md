---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-4 — Identity: one header, derived at boot, nothing else

## Decision

The relay runs `<executable> --version` once at startup (`Chrome Headless Shell 159.0.8154.6`) and passes
`--user-agent` built from it: the standard desktop Chrome string for that version, with `Chrome/<major>.0.0.0`,
on Linux `X11; Linux x86_64`, without `HeadlessChrome`. The version is never written in the repository, so an
image rebuilt on a newer Playwright keeps a truthful header. If the version cannot be read the relay does not
start (AD-web-5): an invented header is a worse failure than none. Nothing more is done to look like a person: no
stealth scripts, no captcha solving, no proxy, no fingerprint patching. A site that still refuses is reported as
refused: the skill tells the agent to say so, and which page, rather than retry in other ways.

**Arguments passed to `@playwright/mcp`**, all by the relay and none by the operator's config: `--headless`,
`--isolated` (in-memory profile: no account, no cookie survives the process), `--executable-path
<chrome-headless-shell>`, `--user-agent <derived>`, `--output-dir <dir>`, `--output-max-size 20971520`,
`--idle-timeout 60000`, and `--no-sandbox` only under AD-web-6. `--allow-unrestricted-file-access` and
`--init-script` are never passed.

## More information

Decision `AD-web-4`.
