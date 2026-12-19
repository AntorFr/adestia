---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-22 — The server refuses a lying driver, keeps the configuration file's mode, and holds no re-export of `routes/`

## Context and problem

Four defects of the server share no screen: a driver that declares a capability it lacks
booted anyway; saving the configuration file turned a 0600 file into a 0644 one; the module
comment of `user-tokens.json` said "refresh tokens only" while the file holds access tokens
too; six old route files re-exported what `routes/` owns.

## Decision

- **Conformance at boot.** `start()` builds the driver (`buildDriver` or `options.driverFactory`),
  then calls `assertConformance(driver, driver.describe())` (exported by
  `@antorfr/adestia-drivers`) before `checkPermissions`. A non-conformant driver stops the boot
  with `Driver "<id>" is not conformant:` and one line per issue. It applies to the driver the
  instance arms, built or injected; `start-order.test.ts` pins the stage order. A test double
  that fails the check is repaired in the double, never by skipping the check.
- **Configuration file mode.** `replaceContents` (`settings-file.ts`) reads the target's mode and
  applies it to the sibling it writes with `chmod` (not `writeFile`'s `mode`, which the umask
  masks) before the rename; the in-place fallback keeps the inode and so the mode. A target
  that does not exist yet keeps the default mode.
- **`user-tokens.json` comment.** The module comment names the access token and its expiry
  (kept so a second turn within the hour does not call the provider again); the file stays
  0600, never in a cookie or in the agent's workspace. A guard test fails if the comment
  claims "refresh tokens only" while `Entry` carries `accessToken`.
- **No `register*` re-export.** `callback.ts`, `files.ts`, `pages.ts`, `static.ts`, `watch.ts`
  and `mcp-routes.ts` re-export nothing from `routes/`; `app.ts` imports from `routes/`;
  `index.ts` stays the package's public type surface and its `export type … from` lines point
  at `./routes/…`. A suite test guards both parts.

## Consequences

- Good: a lying driver is a refusal at boot, with the gap named.
- Good: a configuration file kept at 0600 stays 0600 after a save (P-10).
- Bad: an instance whose driver lies does not boot.

## More information

Decision `AD-22` (server tranche). Journeys P-10 and P-14 describe both behaviours; the page is
`docs/systemes/instance.md`.
