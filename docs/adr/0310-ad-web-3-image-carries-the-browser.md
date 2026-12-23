---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-web-3 — The image carries the browser Playwright itself would install, on both architectures

## Decision

In the runtime stage, after `yt-dlp`, one `RUN` installs `chromium-headless-shell` with the `playwright-core`
CLI that `plugins/web/node_modules` holds, into `PLAYWRIGHT_BROWSERS_PATH=/opt/browsers` (readable by the `node`
user), then `install-deps chromium-headless-shell` for its system libraries, then clears the apt lists.
Playwright publishes the amd64 and arm64 builds and records the exact revision in its own `browsers.json`, so
the Chrome is aligned with `playwright-core` by construction, not by a number copied here. The build argument
`WEB_BROWSER` (default `on`; `none` skips both the dependencies of AD-web-2 and the browser, as
`YT_DLP_RELEASE=none` does for yt-dlp) gives an image without the layer; the plugin, if named in
`extensions.tools`, mounts and says it has no browser (AD-web-5). The size cost per architecture is measured at
build and written in `CHANGELOG.md`.

## Considered options

- Downloading Chrome for Testing by URL — rejected: it has no linux-arm64 build.

## More information

Decision `AD-web-3`.
