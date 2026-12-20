---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-acces-refuse-2 — `POST /auth/logout` also ends the provider's session

## Context and problem

Signing out of Adestia while the identity provider's SSO cookie lives lets the same account in
again silently: a refused person cannot try another account.

## Decision

`POST /auth/logout` clears `adestia_session` and `adestia_refused`. For a document request
(`Accept: text/html`) under OIDC it then asks the discovered provider for its
`end_session_endpoint` and redirects there (RP-initiated logout) with `client_id`,
`id_token_hint` when the refused cookie carries one, and `post_logout_redirect_uri`
(`auth.oidc.postLogoutRedirectUri`, default `<origin of redirectUri>/`; the empty string sends
none). The session cookie does not keep the id token (it is near the size limit with groups),
so a signed-in sign-out sends `client_id` alone. Back at `/`, a visitor with no session meets
the sign-in gate and **Sign in** reaches the provider's login screen. When the provider
advertises no `end_session_endpoint`, or discovery fails, the redirect goes to
`/auth/login?switch=1`, which adds `prompt=login` to the authorization request. A fetch
(`Accept` other) still answers `{signedOut: true}`. It is the route the cog menu's **Sign out**
(E-15) posts to, so an authorised account signs out of the provider too: one mechanism.
`OidcClient.endSessionUrl(hint?)` stands beside `beginLogin`.

## Considered options

- Clear the session only and rely on `prompt=login` always — rejected: a provider that ignores
  `prompt` reconnects the same account silently.

## Consequences

- The deployment lists the post-logout redirect URI in the provider's client; the repository
  changes no provider configuration.

## More information

Decision `AD-acces-refuse-2`. Journey P-1, screens E-1 and E-15; page `docs/systemes/instance.md`.
