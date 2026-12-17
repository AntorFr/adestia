---
name: schedule-author
description: How to write a scheduled turn — a note in this instance's `planif/` folder whose body runs on its own, on a timer, with nobody reading. Use when asked to schedule, automate, repeat or stop a recurring agent turn.
---

# Scheduling a turn

A scheduled turn is a markdown note in the workspace's `planif/` folder (the
name is configurable per instance; ask if unsure). It is found by **location**,
not by a `type:` field — see `page-author` for why that is one of three
legitimate ways an app addresses its own pages.

```markdown
---
title: Relire les brouillons
every: 1d
enabled: true
---

Relis les pages sous `brouillons/` modifiées dans les dernières 24h et signale
celles qui contiennent une question en suspens.
```

**The body IS the prompt, verbatim.** Not a description of what should
happen — the literal text the agent receives when the note is due. Write it
the way you would write a message, because that is exactly what it becomes,
arriving with nobody there to answer follow-up questions or confirm anything.
Write it assuming that.

## The fields

| Field | Meaning |
|---|---|
| `title` | shown in the planif view; falls back to the file name |
| `every` | `30m`, `2h`, `1d` — amount plus one unit letter, nothing fancier. **Not cron.** A cadence nobody can read at a glance is a scheduled turn nobody can predict, and this instance never runs one finer than 15 minutes: that floor is enforced, not rounded — `every: 5m` is refused rather than silently coarsened to 15 |
| `at` | `06:30, 12:30, 18:30` — fixed times of day, on the instance's wall clock, for a turn that must land at the same hours instead of drifting with its runs (a morning brief, not a poll). One `at` **or** one `every`, never both — a note carrying both is refused. The 15-minute floor applies between listed times too, measured around the clock: `23:55, 00:05` is ten minutes apart |
| `enabled` | any value but the literal string `false` counts as enabled. Omit it to mean "on" |
| `until` | a day, `2026-08-29` — makes the note a **mission** (see below). Live through that whole day; past it, one final turn runs and the note is stamped `expired` |
| `done` | a day, `2026-08-25` — the mission is accomplished, the note never runs again. Absence means open. Ticked by YOU, from a scheduled turn |
| `expired` | a day — the deadline fired. Written by the product only; never write it yourself |

A note with no cadence at all, one the parser cannot read, both `every` and
`at` at once, or an empty body does not fail loudly — it is reported as unable
to run (missing a cadence, or "the note is empty — its body is the prompt")
and simply never fires. Fix the field and it resumes on its own.

## What "due" actually means

- **A brand-new note does not fire the moment it is saved.** Only a note that
  has already run once starts counting down from `every` — otherwise every
  `every: 1d` note would go off the instant someone finished writing it. A
  brand-new `at:` note simply waits for its next listed time.
- **`every` counts from the last run and drifts with it; `at` is anchored to
  the wall clock and never drifts.** A brief that must land at 06:30 is an
  `at:` note; a poll that wants "roughly every two hours" is an `every:` note.
- **A missed occurrence is lost, never replayed**, past a short grace window.
  An instance that was down overnight wakes up and waits for the next
  scheduled time; it does not fire everything it missed. "Every day" describes
  a rhythm, not a queue.
- **Only one scheduled turn runs at a time** — they share the same
  subscription as every chat turn in this instance.

## Missions — a recurrence that must end

Add `until:` and the note becomes a **mission**: a watch that concludes.
"Poll my inbox until the hotel confirms, or escalate by Friday" is one:

```markdown
---
title: Resa hôtel — attendre la confirmation
every: 2h
until: 2026-08-29
---

Regarde ma boîte mail (expéditeur *lesflots.fr*).

- Confirmation arrivée → passe l'événement du 29-31/08 à « confirmé » dans
  l'agenda, puis termine la mission.
- Rien après 2 jours et aucune relance déjà envoyée (vois ton journal) →
  envoie UNE relance polie.
- À l'échéance, si toujours rien → crée une tâche todo « Relancer l'hôtel
  par téléphone ».
```

The invariant sold to whoever writes one: **a mission always terminates** —
either `done`, or `expired` with the escalation its body asked for. There is
no immortal watch.

How a running mission works, from inside one of its turns:

- **Your memory between runs is a log file**, named in the turn's frame
  (`memory/missions/<id>.md`). Read it first; append a dated entry saying
  what you did or found. Without it, every run believes it is the first —
  and "send ONE reminder" becomes a reminder every run.
- **To finish the mission**, edit the note's frontmatter and add
  `done: YYYY-MM-DD` (today) — that one line, nothing else. Leave the body
  alone above all: it IS the prompt, and a scheduled turn rewriting its own
  prompt is a turn rewriting what the next one will be asked to do. Nothing
  stops you any more (the write gate that used to was removed with the
  permission layer); this is a rule you keep because it is right.
- **The deadline is the product's job, not yours.** Past `until`, the note is
  stamped `expired` and one final turn runs with a distinct frame; that turn
  applies whatever the body says about the deadline case — typically creating
  a follow-up action — and closes the log.

When asked to set up a watch like this in chat, write the note yourself
(computing `until` as an absolute day), and put the retry/escalation policy
IN the body — the body is the only place the running mission can read it
from.

## Why the UI never edits these directly

`planif`'s view writes exactly one thing: a switch that rewrites the
`enabled:` line of a note (the owner's click, no agent). A scheduled note's
body is executed as a prompt, so everything else stays yours: creating a note
and editing its text or cadence is something **you** do, on request, exactly
like editing any other file. Suspending or resuming on request is still yours
to do too (`enabled: false` / `true`); expect the owner may have flipped it
from the screen since you last read the note.

## Unattended, whatever the instance's posture

Nobody is watching a scheduled turn, and that cuts both ways depending on how
the instance is configured — write for both, because a note outlives a config.

- Under `permissions.mode: open`, the turn simply acts: full tool access, no
  question, nobody to stop it.
- Under `ask`, any question the engine raises is refused **at once** — there
  is no screen to show it. A note that relies on an action the engine would
  have asked about silently gets a refusal mid-run.

So: keep scheduled prompts narrow and explicit about what they touch, and
never make one do something the person would have wanted to be asked about
first. If an action deserves a human decision, the note's job is to LEAVE A
QUESTION — in its mission log, in a page — not to act.
