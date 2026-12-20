---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-8 — The skill says when, not how

## Decision

`plugins/web/skills/web/SKILL.md`, delivered by `deliverSkills`: use the browser when the ordinary read fails
(403, a challenge page, a page built in JavaScript, something to click), not otherwise; read the file of the page
rather than ask again; say plainly when a site refuses anyway, and stop; never try to bypass a challenge. It
names no tool the relay withholds.

**Dimensions.** *Security*: AD-web-1, AD-web-4 and AD-web-6; the agent can reach any URL its pod can, as with
`curl`; no secret is passed to the plugin. *Failure*: AD-web-5. *Observability*: MCP health on E-10, the relay's
one-line start error, the withheld-tool error naming the tool. *Data*: the output folder only (AD-web-7); no
migration. *i18n*: none, no screen. *Cost*: the image, measured per architecture.

## More information

Decision `AD-web-8`.
