---
status: retired
date: 2026-12-17
decision-makers: mandataire (adestia-docs-regime)
---

# AD-19 — The chat race: a message sent before the turn is posted is held

## Decision (as it holds today)

`send` holds a message sent while a turn is starting: the Stop button reads `live.running`, which
is up from the keystroke, and a second message sent in the gap before the POST is drawn as held
and queued like any other message sent during a turn (P-2 step 4), never started as a fresh
turn. The browser test that pins it stays in the suite; the change is in `CHANGELOG.md`.

## Why it is retired

The decision was the account of a fix already merged into `main`, written as a change of
behaviour. It binds nothing beyond the behaviour above, which P-2 step 4 and the browser test
keep. The file is kept so the identifier resolves.
