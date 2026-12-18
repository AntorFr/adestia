# Pages — the project summary: the table and its settings

Part of `docs/systemes/pages.md` and of `docs/systemes/pages/ecrans.md`. Screens: E-synthese-1
Project summary, E-synthese-2 Table settings. Journey: P-synthese-1. Needs: B-synthese-1 to
B-synthese-5. Decisions: AD-synthese-1 to AD-synthese-5. Data: `docs/systemes/pages/donnees.md`
(Project summary). Mock-up: `docs/maquettes/synthese-projets.html`.

Both are drawn by the core like E-7: the layout registered for `project-summary` in
`useContributions.ts`, before the plugins', in `app/Synthese.tsx` (`SyntheseLayout`),
`synthese.ts`, `app/SyntheseSettings.tsx`, `styles/synthese.css`. Light and dark, desk and phone.

## E-synthese-1 — Project summary

The page's own text first, then a toolbar, then the table. The toolbar is one line: the page
title on the left, **Table settings** (icon `sliders-horizontal`, only where the page can be
written) on its right, then in the same band the count (« 7 projects », « 1 project », « 3 of 7
projects » when a filter hides some), **Filter** (opens a row of filter chips; each chip is one
column, its condition and a remove `×`) and the chips.

**Sort.** Header cells are buttons: a click cycles ascending → descending → none (`aria-sort` and
an arrow icon, `arrow-up` turned half a turn when descending, say it); one column sorts at a time;
empty values go last whichever the direction. Text sorts by locale, number numerically, date by
its ISO text, list by the order of its values. **Filters**: text *contains*; number *from … to …*;
date *from … to …*; list *one or more values* plus *Other* (values outside the list) and *Empty*;
all filters apply together. Sort and filter are view state (AD-synthese-5): kept in memory per
summary page for the session, so opening a project and pressing the browser's back returns to
the same view; the scroll position is the browser's own. A reload loses them.

**Cells.** The **Name** cell is a link to `#/page/<path>` (with `?store=` when two stores hold it),
always first, never defined. The **Status** column draws the `adestia-stat` tone chip (`toneOf`),
never a bare word; a date reads in the reader's language; a number is right-aligned. On a phone
the table scrolls sideways under a frozen Name column; nothing wraps into a card. The table is
the charter's `tableblock` look (`--surface`, `--border`, `--text-sm`): one row per project,
sticky header, row height `--space-8`, no zebra, drawn whole (500 rows scroll and sort without a
visible stall; no virtualisation).

**Editable cells** (B-synthese-5). At rest a desk cell is a plain value with a dotted underline
that tells it can be changed; a read-only cell has neither underline nor affordance. The control
opens on hover or focus, always on a phone: a text, number or date input (confirmed by Enter or
blur, cancelled by Escape) or, for a list, the shared select with the list's values. States of
a cell: *rest*; *editing*; *saving* (the cell's own spinner, disabled); *refused* (the control
stays open, `--danger` border, alert icon and the reason under it: « Not a number » [Pas un
nombre], « Not a date (YYYY-MM-DD) » [Pas une date (AAAA-MM-JJ)], « Not in the list » [Hors de la
liste]); *write refused* (« Write refused » [Écriture refusée]) and *revision conflict* (« This
page changed. Reload ») say so in the cell and leave the old value; *read-only* (a column not
editable, a page the user may not write, the offline state with E-32 as the explanation). A value
already on a page outside the list is shown as written with a small « outside the list » [hors
liste] mark and its cell opens on the list. Between a save and the index refresh the cell keeps
the saved value; if the write is then refused the old value returns with the reason.

**States of the screen.** *loading* (the index is not there yet: the shared line « Loading… », no
table); *empty scope* (« No project here. » [Aucun projet ici.] with the scope named on a second
line, « Direct children » / « Whole depth » [Enfants directs / Toute profondeur]; with scope
`space`, « No project in this space. » [Aucun projet dans cet espace.]); *filtered to nothing* (« No
project matches. » [Aucun projet ne correspond.] with **Clear filters** [Effacer les filtres]);
*normal*; *unreadable column line* (a reference notice, warning icon and words, above the table:
« Column line n is unreadable and is left out: <the line as written> » [La ligne de colonne n est
illisible et laissée de côté : …], the column absent); *unknown scope* (the page reads as
`children` and says « Unknown scope « x »: showing direct children » [Portée « x » inconnue :
enfants directs affichés] in the same place); *no column defined* (Name plus `project-status`,
`start`, `due`); *index failed or not answering after loading* (« Something went wrong. Try
again. » [Une erreur est survenue. Réessayez.] with **Retry** [Réessayer], no table); *offline*
after a first load (the last list is kept, every cell read-only, E-32 above); *permission
refused* to read the page (E-8, no table); *extreme* (a Name longer than the column wraps on at
most two lines, the full title in the tooltip; a long value truncates on one line with the full
text in the tooltip; many columns scroll sideways under the frozen Name). Roles: whoever reads the
page sees the table; whoever may write a project's page edits its cells; whoever may write the
summary page sees **Table settings**.

Texts: **Filter** [Filtrer], **Table settings** [Réglages du tableau], count and refusal texts
above.

## E-synthese-2 — Table settings

The shared sheet (a bottom sheet on a phone), titled **Table settings** [Réglages du tableau].
**Scope** [Portée]: a radiogroup *Direct children* [Enfants directs] / *Whole depth* [Toute
profondeur] / *Whole space* [Tout l'espace], each with a one-line help (« Only the projects
directly under this page » [Seulement les projets directement sous cette page], « Every project
under this page, at any depth » [Tous les projets sous cette page, à toute profondeur], « Every
project of the space » [Tous les projets de l'espace]). **Columns**: one row per column —
**Field** (text; suggests the keys found on the projects of the scope; the three defaults are
offered by their names), **Name**, **Type** (select: Text, Number, Date, List), **Values** (only for
List: the token entry, one value per token, an empty list refused), **Editable** (a switch), move
up / down (and a grip to drag on a desk), remove; **Add column** [Ajouter une colonne] at the end.
Refusals under the row: « Two columns on one field » [Deux colonnes sur un même champ], « A name is
needed » [Il faut un nom], « A field is needed » [Il faut un champ], « Add at least one value »
[Ajoutez au moins une valeur], « « | » cannot be used here » [« | » est interdit ici].
**Cancel** / **Save**; Escape and Cancel change nothing, and **nothing is applied before Save** (no
live preview). Saving writes `scope` and `columns` in the summary page's frontmatter
(AD-synthese-2, AD-synthese-4); *saving*, *write refused* (« Write refused »), *revision conflict*
(« This page changed. Reload » [Cette page a changé. Rechargez]) and *offline* behave as the
folder-settings sheet (`docs/systemes/pages/ecrans-creation.md`, E-39), the errors under the
footer, the sheet staying open with its edits. With no column defined the sheet shows the three
default columns as rows (`project-status` named Status, `start`, `due`), none editable. No loading
state: the page is already read. Extreme: long names truncate on one line with the full text in the
tooltip; thirty columns scroll inside the sheet.

## Components

Existing: `Button`, Loading / `EmptyState` / Failure / Notice, `.adestia-stat`, `Sheet`,
`Segmented`, `Field`, `SettingRow`. Five are specific to the summary, in `styles/synthese.css`
(the token entry in `ui/TokenEntry.tsx`), with no new token, each entered in `docs/charte.md` § 4:

- **Summary table** (`Synthese.tsx`), described above.
- **Sortable header button**: a `<button>` filling the header cell, label plus an arrow icon only
  when sorted, `aria-sort` on the cell, focus ring `--focus`, hover `--surface-hover`.
- **Filter chip**: a pill (`--radius-full`, `--surface-2`) naming column and condition with a
  remove `×` button (`aria-label` « Remove filter »); states rest, hover, focus, editing (opens its
  condition control in a popover).
- **Inline editable cell**: the states above.
- **Token entry** (the values of a list column in E-synthese-2): an input that turns Enter or a
  comma into a removable token; Backspace on an empty input removes the last; duplicates and `|`
  are refused with a reason under the field; tokens wrap, none truncated below 20 characters.
