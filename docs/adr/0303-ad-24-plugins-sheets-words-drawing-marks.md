---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-24 (plugins) — Plugin sheets, whole-sentence words, drawing rules and chrome marks

The shell's decision `AD-24` is a different record; this one binds the plugins. "AD-24 a/b/c/d" always
names the parts below.

## Context and problem

The plugin screens carry native dialogs, sentences built by concatenation, drawing defects and
decorative emoji. A defect is reproduced by a test or a capture before it is fixed (AD-16).

## Decision

(a) **A plugin's dialog is its own copy of the shared sheet.** The atelier's layout reset and the voyages'
refused or impossible gesture each use `web/sheet.js` (AD-14 b: `makeSheet(t)`, `role="dialog"`, scrim,
Escape, Tab kept inside, focus returned) in its *message* form: no new component, no new contract.
Atelier: a question and two buttons, *Cancel* (focused first, because the gesture destroys the layout;
Escape and the scrim also cancel) and *Discard my layout* / *Abandonner ma mise en plan* (accent, destructive
wording); confirming runs the reset, cancelling does nothing. Voyages: the refusal or failure is the
sheet's body, one button *Close* (Escape and the scrim too); the card stays where it was and the board
repaints when the sheet closes, so a half-updated board never shows under it. The answer is asynchronous: the
gesture's code continues in the button's handler. Inside the atelier's bench mode (`.atelier-full`, one
z-index above the sheet), the sheet takes the higher z-index in that mode only.

(b) **Words the plugins compose are whole table entries.** A phrase built by concatenation or a template
with an English word around a `t()` gets an entry or a `%`-parameter, so the whole sentence is in the
table. The sentences the server builds (E-23, E-27) are not translated. A count of one reads
`'%n piece': '%n pièce'` beside the plural entry; zero reads « 0 pièce ». The date of `:::content{on=…}`
is drawn through the shell's locale (`Intl.DateTimeFormat`); a value that is not a date is drawn as written.

(c) **Drawing.** E-28's `taille()` reads the box's current client height in walking mode and redraws on
the mode change and on resize. E-30, when the scanner closes and its opener is disconnected (the
composer folded its buttons), puts the focus in the composer's field. In project-management, `--warning`
means one thing: the owner's *Amber* assessment (`.pm-timeline__span--amber`, `.pm-subproject__ico--amber`,
the Amber chips). Inferred lateness (`.pm-timeline__span--late`, the late-milestone rules) is drawn by
shape, a dashed outline in `--text-muted` over the same raised surface, plus the hover word. `css.test.js`
holds the rule: in `pm.css`, `--warning` appears only in selectors that name `amber`.

(d) **The marks kept in plugins.** No icon is added: the sprite's closed list is enough. *Content marks*
are the author's or the engine's data and stay: `journal.ico`, an item's `ico`, the trip item types of
voyages, a manifest tile `ic:`, the `⛰` of a route card, the `🎧`/`🎬` media fallback of listening-post.
*Chrome companions*, an emoji the plugin itself puts beside a word or on a control, are icons of the closed
list or nothing: `file-text` for a page chip, `pen-line` and `paperclip` on todo rows, `archive` on the
journal, `triangle-alert` for warnings in listening-post and parcours; the voyages hints, the follow and
walking-mode buttons and the atelier's « Done » carry no emoji. `✦` and `✓` are typographic glyphs of the
plugins' vocabulary, not emoji. Each mark keeps a text name (`title` or a visible word); an icon never
stands alone. A test in `plugins/test/` lists the chrome companions it forbids in `web/*.js` string
literals, with an allow-list of the content marks by file.

## Considered options

- A shell helper in `PluginApi` (`api.confirm`) — rejected: a contract surface (AD-8).
- A toast for the voyages' refusal — rejected: it would vanish before being read.
- Moving lateness to `--danger` — rejected: it would read as the owner's *Red*.

## More information

Decision `AD-24` (plugins). Screens E-25, E-26, E-28, E-30, E-31: `docs/systemes/plugins/ecrans.md`.
