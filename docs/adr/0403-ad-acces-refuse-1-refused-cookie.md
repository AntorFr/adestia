---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-acces-refuse-1 — A refused login leaves a short signed `adestia_refused` cookie, and the shell asks who it was

## Context and problem

An OIDC account in no allowed group must meet a screen that names it, not a bare JSON 403. The
server stays stateless: two signed cookies, no session table.

## Decision

`/auth/callback`, when `isAllowed` fails, sets `adestia_refused` (signed like the session cookie,
`path: /`, `httpOnly`, `sameSite: lax`, `secure` as for the session, ten-minute ceiling)
carrying `displayName`, `userId` and the `id_token` (the logout hint), clears the login cookie,
sets no session and redirects to `/`. The shell gets 401 from `/api/instance` as for any
anonymous caller; on a 401 it asks `GET /auth/refused`, which answers `{ displayName }` from that
cookie (200) or 401 without it. With an answer, E-1 shows the refused gate naming the account;
without, the sign-in gate. Other callback failures (no sign-in in progress, provider down,
expired login) answer JSON: they are not a refused account. A forged, expired or absent cookie
is absent.

## Considered options

- A server-rendered HTML page — rejected: outside the charter and the `t()` locales.
- A session for the refused account that `/api/instance` answers 403 on — rejected: the whole
  instance would have to remember to distrust a session cookie.

## Consequences

- Reversed if the id token pushes the cookie past 4000 characters (`COOKIE_LIMIT`, under the
  4 KB a browser keeps): the hint is dropped and sign-out falls back as AD-acces-refuse-2 says.

## More information

Decision `AD-acces-refuse-1`. Journey P-1, screen E-1; page `docs/systemes/instance.md`.
