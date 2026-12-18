# Pages — the screens that create and set up: New from template, Create, Folder settings

Part of `docs/systemes/pages.md` and of `docs/systemes/pages/ecrans.md` (E-3, E-4 and the editor
screens). Screens: E-36 New from template, E-38 Create (the **+**, its list and the folder-name
sheet, Rename), E-39 Folder settings, and the **Folder** link. Journeys: P-20, P-21, P-23. Needs:
B-30, B-32, B-33, B-35, B-39, B-40, B-nouvelle-page-1. Decisions: AD-36 to AD-39, AD-42. Data and
routes: `docs/systemes/pages/donnees.md`. Mock-ups: `docs/maquettes/nouveau-modele.html`,
`etat-projet-page.html`, `rename-e37.html`, `dossier-reglages.html`.

## E-36 — New from template

`app/NewFromTemplate.tsx` (the sheet, with E-3's button), `app/templates.ts` (seed sources, file
name, store order), `styles/components.css` (image card), in the shared sheet. Choose a shipped
template, name the page, create it in the folder and open it in editing (E-4). A page can also be
created by asking the agent. Opened from the **New from template** button of E-3 (shown by E-3's
rule: the folder in `writableFolders` and a template shipped), or from the **+** of E-38 on a
creation's template.

Content, top to bottom: the templates as cards (picture, name, one line; the first selected by
default; arrow keys move, a click selects), a **Title** field (focused on open), **Cancel** and
**Create** (the accent button). From the home the sheet has one more field, **Folder** (a native
`select` in a `Field`, `.adestia-select`): the root first, labelled « Root » (fr « Racine »), when
`''` is writable, otherwise the list opens on the first writable folder, then the other
`writableFolders` in path order; the choice is kept only for that opening; the field is absent
while the index has not answered (Create inert) and absent when opened from E-3 (the open folder
is the place); with one writable folder it is still drawn, with that option. A creation opens
directly on its template, listed in the plugin's `templates` key or not, without the gallery; the
gallery opened from E-3 lists every core seed, **New page** included.

| State | What is drawn | Notes |
|---|---|---|
| Loading | the shared loading row in place of the cards, **Create** inert | while the templates' files are read |
| Template unreadable | the shared error line naming the template, with **Retry**; the other cards stay usable | from a creation: the card is replaced by « This template cannot be read » and Create is inert |
| Ready | one card selected, empty title | **Create** is inert with an empty slug and says why under the field: « Give the page a title with at least one letter or digit. » (fr « Donnez à la page un titre d'au moins une lettre ou un chiffre. ») |
| Name taken | « A page named "<slug>" already exists here. Choose another title. » (fr « Une page nommée "<slug>" existe déjà ici. Choisissez un autre titre. ») under the field, field in the error colour; from the home the folder is named: « … already exists in <folder>. … » (fr « … existe déjà dans <folder>. … ») | judged on the logical path across the union of stores (index) and on the `409` of the write; nothing written, focus back on the field; **Create** stays available |
| Writing | **Create** inert with the shared busy mark | one write at a time |
| Write refused | « The page could not be written. Try again. » (fr « La page n'a pas pu être écrite. Réessayez. »; with the Folder field: « … written in <folder>. … ») in the sheet, title kept, Create available again | any other failure of the `PUT`, offline included (E-32 shows above) |
| Done | the sheet closes and E-4 opens the new page, read-write | the user lands where the forms (E-35) are |
| No template | the E-3 button is not drawn | the core ships « Project summary » then « New page », so where the folder can be written the sheet always has a card |
| One seed only (opened by **New page**) | the single card selected, with its name and line (« New page » / « An empty page, with just a title. »; fr « Nouvelle page » / « Une page vide, avec seulement un titre. »); no picture, no empty space; no Folder field; Create writes `<folder>/<slug>.md`; Name taken reads « already exists here » | the card is carried by the core, not read from a file, so Loading and Template unreadable do not apply |

Keyboard: `Esc` closes (focus returns to the button), `Enter` in the field creates. Phone: the
shared bottom sheet, cards in one column, a long name or line wraps, a long title scrolls in its
field, the file name is cut at 80 characters. Texts in `en` and `fr` (« Nouveau depuis un modèle »,
« Titre », « Créer », « Annuler »). Rights: Owner, User and Agent all write where the folder can be
written; the button is hidden only where the folder cannot be written (a read-only store, a folder
an app absorbs) or no template is shipped. A write is the page's write (AD-etat-projet-3); an
error is a line inside the sheet, never a toast.

**Model « Project summary »** is a core card (picture 160×72, name « Project summary », one line
« A table of the projects of a folder ») that creates a page with `type: project-summary`, no
`columns` (so the defaults), `scope: children` and a line of text; the title is the name typed.
**« Project status »** (`project-management`) opens E-4 on a page with a summary section, a
two-column band (progress and milestones, risks) and the timeline; the two written blocks start
empty with a sentence that names **Edit data**.

## E-38 — Create

`app/CreateEntry.tsx` (the **+** or the buttons, the name sheet, the call to `POST /api/folders`;
the typed name goes through `slugOf` and a name it reduces to nothing leaves Create disabled),
`app/Creations.tsx` (the declared list, the buttons), `app/creations.ts` (core table, merge with
enabled plugins, scoping), `app/RenameFolder.tsx`, reusing `EmptyState`, the shared sheet and E-36.

**Places.** The main one is the **+** (B-32): (a) on E-2, with tiles or without, beside the « Ask »
button, outside the hero (a skin that replaces the hero does not remove it); (b) in the E-3 header,
beside **New from template**, which stays as the template shortcut. The complement: (c) E-2 with no
tile and no section but Settings keeps « Nothing to show yet. » (fr « Rien à afficher pour
l'instant. ») and shows the entry buttons (at least **New folder**) and one line « or turn a plugin
on in Settings » (fr « ou activez un plugin dans les Réglages »), where « Settings » links to the
Plugins page (E-37); a folder created from here ends this state, and the buttons are hidden while
the list is open; (d) E-3 empty (« This section holds nothing yet »): the entries of the folder as
buttons. The **+** is drawn whenever the list for the place is not empty; the list is empty only on
a read-only root or folder, where nothing is drawn (every entry creates a page or a folder, so
each needs the write right). On the home, **New folder** is drawn only when `''` is in
`writableFolders`, a `template` button only when at least one folder is; on a read-only root E-2
keeps « Nothing to show yet. » and the hint to edit the configuration.

**List.** A sheet titled « Create » (fr « Créer »; centred on a desk, a bottom sheet on a phone) of
**Action rows** (`.adestia-action-row`, `app/Creations.tsx`), one per line; choosing one closes the
list and does what the button does. The buttons are the same list everywhere, filtered by where
they are valid (`home`, `folder`) and, in a folder, by `writableFolders`; the same rows are the
buttons of the empty states, which keep `EmptyState` and its text line. The **+** is a ghost
`Button` with the `plus` icon and the `aria-label` « New… » (fr « Nouveau… »).

**Buttons.** Icon, label, one line. Core: **New folder** (fr « Nouveau dossier », `folder-plus`,
valid on the home and in a folder, where it makes a sub-folder) and **New page** (B-nouvelle-page-1;
fr « Nouvelle page », `file-text`, the default creation icon; line « An empty page, with just a
title. »; valid in a folder only, and only where the folder can be written, never on the home).
Plugin buttons come from enabled plugins only and carry the plugin's name as a caption when two
buttons in the list being drawn share a label; a plugin's `icon` is a name of the closed icon set,
a name outside it (or none) falling back to the plain page icon. Wording: en « New folder », « Folder
name », « Create », « Cancel », « Rename », « Root », « Task list », « Journal », « New page »; fr
« Nouveau dossier », « Nom du dossier », « Créer », « Annuler », « Renommer », « Racine », « Liste de
tâches », « Journal », « Nouvelle page ».

**What a button does.** `folder` (core only): the folder-name sheet. `template`: opens E-36 on that
template, in the open folder or, from the home, with the **Folder** field. **New page** is a
`template` button on the core seed `core/page`, opened without the Folder field. A line never
fills the composer or asks the agent.

**Folder-name sheet** (`ui/NameSheet` with a `submitLabel`): `Sheet` + `Field` (error with its alert
icon) + two `Button`s. Entering a name that the slug rule refuses shows « this name cannot be
used » under the field; a name taken, in any store, is refused under the field and nothing is
written. While writing the button is busy and inert, the field read-only. A write refused leaves
the sheet open with the existing « write refused » line.

**States of the list.** Loading: until `writableFolders` has answered the **+** is not drawn (no
placeholder); an index in error leaves it absent with the shell's own error line. Offline: the
list opens (local data); choosing an entry and writing fails with « write refused », the sheet
staying open (E-32 shows the banner). Extreme: the list scrolls inside the sheet, a label or line
longer than the row wraps, two identical labels each carry their plugin's name. **First state of
a Journal creation**: the cover page opens beside a folder that does not exist yet; the Journal
screen shows nothing new until the first entry creates the folder.

### Rename (B-35)

**Control.** A text button with the `pencil` icon and the label **Rename** in the E-3 header, after
**+** and **New from template**; on a phone it keeps its icon and its accessible name and drops the
visible word (`.adestia-btn__word` hidden). It is drawn by `canRename`: the folder and its parent in
`writableFolders`, the folder in `folders` (an address typed for a folder that does not exist shows
the usual empty state, no control), and `ownerOf` empty (never on a folder an active app owns), so
it is never shown to meet a 403.

**Sheet.** The folder-name sheet in rename mode, title « Rename folder », the field preset to the
last segment only (the parent path above it as plain `--text-muted` text, not editable), text
selected on open (`data-autofocus`), buttons **Rename** and **Cancel**. Rename is disabled while
the field is empty or its slug equals the current last segment, or while the request runs. Enter
confirms, Escape closes; focus returns to the Rename control. The sheet sends the **slug** of the
typed name. Errors, under the field, the sheet staying open: 409 « name already taken » (also for a
name taken in another store), 400 the slug rule's message, 422 the server's reason in words
(« this folder is named in the configuration », « several stores hold this folder »), 403 « this
folder cannot be written », 404 « this folder no longer exists » with **Close**, any other failure
« Something went wrong. Try again. » (fr « Une erreur est survenue. Réessayez. ») with **Retry**.
Offline: the same generic line (E-32 shows the banner), the typed name kept, nothing written.

**After.** The sheet closes, the shell opens E-3 at the new path (the tab, if the folder was open
in one, is rewritten, and every tab of a page inside it too) and reads the index again. If
`unrewritten` is above zero, a notice under the E-3 header, `.adestia-notice` (`ui/Notice.tsx`:
`role="status"`, the `triangle-alert` icon, `--text` on the `--warning` tint, buttons under the
sentence below 820 px, no animation), says « 2 pages still point to the old name » (fr « 2 pages
pointent encore vers l'ancien nom ») with a **Details** button (neutral `--sm`, `aria-expanded`,
`aria-controls`) that unfolds a column of links to the pages (each target at least 24×24 px,
wrapping) and **Close**; it stays until closed or until the user leaves E-3, and is not a toast.
The route answers a count, not a list, so the shell finds the pages by reading the pages the index
lists (eight at a time, the first 400 at most, stopping at the count) for a path link into the old
folder; the list can be shorter than the count and says so when it finds none. `unrewritten` of
zero draws nothing. Roles: Owner and User alike. Extreme: a long name wraps in the field and is cut
by the slug rule's length limit; a folder of thousands of pages shows the busy state until the
answer, and a refusal never leaves the sheet half-applied. Not offered: moving a folder, a
redirect from the old name, an undo, renaming from E-2's tile.

## E-39 — Folder settings

`app/FolderSettings.tsx` (reads the folder's entry of the index, passed by `Canvas.tsx`; writes to
`PUT /api/folders/settings`), the shared sheet, and three components under `app/ui/`: the **setting
row** (`SettingRow.tsx`: label, optional help, control), the **icon picker** (`IconPicker.tsx`) and
the **colour picker** (`HuePicker.tsx`), each entered in `docs/charte.md` § 4 and styled in
`components.css`; the Cancel / Save row reuses `.adestia-sheet__foot`.

**Places.** **Folder settings** (icon `sliders-horizontal`, not the gear of the app's settings; fr
« Réglages du dossier ») sits in the E-3 header action row, drawn only where the folder is in
`writableFolders` (the settings file lives in the folder). E-3 reached by `?classic` offers it too,
so the choice can always be undone from the interface.

**The Folder link** (B-39, B-40): drawn by the shell, not by a plugin, one component with the
`folder-open` icon in its own row at the top of the body (the folder's name on the left, the link on
the right), when the page shown on E-4 is a folder's replacement page and on the screen of a plugin
that owns the folder, never floating alone. Label **Folder** / fr **Dossier**, target
`#/section/<folder>?classic`; absent on any other page or screen; shown to everybody, including in a
read-only folder (it only navigates). On E-4 it carries the folder's displayed name as tooltip; if
the replacement page cannot be read (refused or missing), E-4 shows E-8 and the link is drawn there
too. A replacement page that points at a missing file opens the classic E-3 with no error screen and
no message.

**The sheet** (a bottom sheet on a phone). Fields, top to bottom, with their exact labels (fr in
brackets):

- **Name shown** [Nom affiché]: a text field preset to the current display name; empty = the
  folder's own name. Help « Empty shows the folder's own name. » [« Vide : le nom du dossier. »]
- **Icon** [Icône]: a radiogroup with a first choice **None** [Aucune] and the six folder
  pictograms of `FOLDER_ICONS` (`sliders-horizontal`, `file-text`, `image`, `list`, `plus`,
  `pen-line`), not the whole icon set; a single Tab stop, arrows choose. The stored name is drawn
  as that pictogram, never as its raw text.
- **Colour** [Couleur]: a radiogroup of the twelve `--adestia-hue-*` tokens plus **None** [Aucune],
  each swatch named by its hue (never a hex).
- **Show attachments** [Afficher les pièces jointes]: a switch, on by default.
- **Replacement page** [Page de remplacement]: a choice among the folder's own pages and
  **None — the classic view** [Aucune — la vue classique]. Help « Opening the folder shows this page.
  The classic view stays one link away. » [« Ouvrir le dossier montre cette page. La vue classique
  reste à un lien. »]
- If the folder declares a plugin `app:`, a read-only line « Opens as the *journal* screen »
  [« S'ouvre comme l'écran *journal* »] and the help adds « It is behind that screen. » [« Elle
  passe après cet écran. »]; `app:` is shown, never edited, there.
- **Cancel** [Annuler], **Save** [Enregistrer]. Escape and Cancel change nothing.

States: *normal*; *empty* (a folder with no setting yet: name = the folder's own name, icon None,
colour None, attachments on, replacement None; Save is enabled); *loading* (the button exists only
once the index has answered, so the sheet opens with its data); *saving* (« Saving… » [«
Enregistrement… »], Save disabled, Cancel stays); *write refused* (error line « The settings could
not be written. Try again. » [« Les réglages n'ont pas pu être écrits. Réessayez. »], the sheet
stays with its entries); *permission refused* (401/403 at Save: « You can no longer change this
folder. » [« Vous ne pouvez plus modifier ce dossier. »], Save disabled); *revision conflict* (« The
folder settings changed. Reload » [« Les réglages du dossier ont changé. Recharger »]; the button
re-reads the file into the fields); *offline* (the sheet stays open and keeps the entries, Save
disabled with « You are offline. » [« Vous avez perdu la connexion. »], enabled again when the
connection returns); *the folder has no page* (the replacement choice is disabled and says « This
folder holds no page yet. » [« Ce dossier ne contient encore aucune page. »]); *the saved
replacement page is missing* (the choice opens on a first entry « *name* (missing) » [« *nom*
(introuvable) »], selected, so Save does not clear it silently; choosing **None** or another page
replaces it); *extreme* (a long name, a long page title and a folder of dozens of pages never widen
the sheet: texts truncate on one line with the full text in the tooltip, the page choice scrolls
inside its own list). Light and dark, desk and phone.

Failure paths of P-23: the write refused keeps the sheet; the settings changed meanwhile give the
conflict line; the folder with no page disables the replacement choice while the other settings
save; the deleted replacement page opens the classic view with no error; offline disables **Save**;
the right to write withdrawn meanwhile says so and disables **Save**; a replacement page that cannot
be read shows E-8 with the **Folder** link still leading to the classic view.
