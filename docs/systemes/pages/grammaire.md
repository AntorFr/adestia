# Pages — the markdown grammar, the directives and the block vocabulary

Part of `docs/systemes/pages.md`. A page is markdown with an optional YAML frontmatter and typed
blocks written with `:::` directives. `packages/content` owns the grammar (`vocabulary.ts`
the closed table, `validate.ts` the judgement, `pipeline.ts` the canonical writer,
`frontmatter.ts`, `fields.ts`, `columns.ts`). Needs: B-23 to B-28, B-31. Journeys: P-5, P-6,
P-17, P-18, P-19. Decisions: AD-32 to AD-36, AD-forms-1 to AD-forms-3, AD-structure-1.

## Directives as a record format

Adestia uses directives as an **editable record format**: one a person edits by hand and a
language model reads without a parser of its own. Three things follow.

- The rendering vocabulary is **closed and validated**, while a block's subject (`type`) is free.
- `type` is `required` where a block has a subject: a missing attribute is a visible refusal, not
  a block that silently lost its subject.
- A block's attributes may span lines. The grammar is a fork of `micromark-extension-directive`,
  pinned by commit, with the end-of-line ban inside a container's `{…}` lifted (a record with
  fifteen fields is read in a column). An unclosed `{` degrades to visible literal text and stops
  at the blank line, damaging nothing after it. The divergence is permanent: it is not offered
  upstream, whose rule is right for prose.

A block is written

```
:::name{key=value title="A title" w=1/2}
body, as markdown
:::
```

A container is written with a **longer fence than its children** (`::::columns` around
`:::col`). The writer (`pipeline.ts`) emits each fence from its depth, so a column holding only a
paragraph closes with `:::` and one holding blocks with `::::`: canonical and deterministic.

## Two rules of the vocabulary

> **A new `:::` name exists when the REPRESENTATION differs. An attribute is added when the
> MEANING differs.**

The set of renderings is closed (a typo on a rendering name draws an empty rectangle, which is
where validation earns its price); the space of subjects is open (`type` has no `values`, so a
new kind of content costs no code, no manifest entry and no restart). `callout` is one rendering
whose kind rides in `type=note|tip|warning`; `content{type=…}` replaces a dozen subject-named
blocks.

**What separates two renderings is what one can DO in them**, not how they look: reading is a
`list`, WRITING is a block of its own, belonging to whoever owns the data (`:::checklist` of
`todo`: ticking a box changes `done:` in ANOTHER page). A name may carry two provenances only
when both draw the same thing: `list` and `timeline` are the same rows or bars written in the
body or queried from the pages below; a name whose two forms draw differently is two renderings
wearing one word. A list known to need an action starts as its own block, because moving later
rewrites the pages that carry the old spelling.

The generic renderings belong to the core: a plugin keeps what assumes its own model. A page
that holds a block a disabled plugin brought opens read-only with a diagnostic; this is why the
generic ones, readable on any instance, are the core's.

## The core's vocabulary

| Block | Body | Attributes | What it draws |
|---|---|---|---|
| `callout` | flow | `type=note\|tip\|warning` (default `note`) | A highlighted aside |
| `content` | flow | `type` (required, the subject), `by`, `on` | A titled passage of prose; its title is the prettified `type` when none is written; `content` means unstructured text |
| `figures` | flow | `view=tiles\|inline` (default `tiles`) | Figures as tiles, from a markdown list; a tile whose value starts with a percentage draws a bar (`role="meter"`, named by the label), written nowhere |
| `table` | flow | none | A markdown table, scrolling, first column emphasised |
| `list` | optional | `source=children\|files` (default `children`), `depth=self\|children\|subtree`, `type`, `pull`, `sort`, `closed=fold\|hide\|show` (default `fold`), `view=rows\|cards\|chips` | Rows: the pages under this one, the files beside it, or the lines written in the block |
| `gallery` | flow | none | A group of images |
| `row` | empty | none | A line break between blocks that share lines; draws nothing |
| `section` | container | `closed=fold` | A titled stretch that holds blocks and columns and can start folded |
| `columns` | container | none | A band of two or three `col` side by side |
| `col` | container | none | One column; holds blocks, never a section or columns |
| `app` | empty | `id` (required), `project` | Declared in the table, drawn by nobody: the validator accepts it and the reader shows the unknown-block diagnostic. Do not write one |

Plugins add blocks through their manifest (`vocabulary`, plus a `gallery` record for the gallery
and the forms: `docs/systemes/plugins/extensions.md`). `timeline`, `subproject`, `progress`,
`milestones`, `risks` belong to `project-management`; `checklist` to `todo`.

### Reserved attributes

Every block accepts these; no spec declares them.

| Attribute | Values | Meaning |
|---|---|---|
| `id` | any | The block's identity |
| `w` | `1`, `2/3`, `1/2`, `1/3` | How much of a line the block takes; closed, because it is a layout vocabulary and not a measurement (`w=37%` would be CSS written by hand in frontmatter) |
| `from` | a plugin id or `core` | Which plugin draws the block; open-valued, a name nothing carries is a visible notice at render time |
| `title`, `ico` | any | What the block is called and the glyph beside it; the READER draws the header for every block, core or plugin, its place following the block (the band of a card, the first line of a callout) |
| `frame` | `card` | The block in a card, its title as the box's band; a block is bare unless the page asks; closed to its one value |

`frame` is the box and `view` is how a block lays out its inside: a list's `view=cards` is a grid
of entries, and a list can be both in a card and a grid. `view` is not a filter on any block: the
checklist's filter is `show`. A value of `view` outside the block's set reads as its default
without a diagnostic.

**`w` is the core's** because a block cannot see its neighbour: consecutive blocks fill a line
until their widths reach one. A run that does not fit is not shrunk (`2/3` then `1/2` gives two
lines). The wrapping floor is a `min-width`, not a breakpoint, because the chat rail takes a
resizable share of the canvas. `:::row` ends a line early; it is a block, so the editor shows it
to be seen and taken out, and `---` keeps meaning a rule. `depth` (`self`, `children`,
`subtree`) is a filter, honoured by the component alone.

### Containers

`section{title, ico, closed=fold}` holds blocks and columns; `columns` holds two or three `col`;
`col` holds blocks. Depth is bounded: a column holds no section or columns, a section holds no
section. `w` and `row` keep their rules at page level and in a section; in a `col` blocks stack
at the column's full width and `w` is ignored, kept in the file. `closed=fold` is the saved
initial state; the reader's fold toggle is local to the screen, writes nothing and works on a
read-only page. Below 820 px the columns stack in source order. A page without containers
parses and serialises as before (B-31): `packages/content/test/fixtures/corpus/` pins the
write-back byte for byte (the source itself when canonical, the `.out` file beside it
otherwise) with the reader's DOM as a `.html` snapshot (AD-32).

## Line formats of data blocks

A block's data stays lines in its body; forms are lenses over them (AD-33, AD-forms-1).

| Block | Line | Reads as |
|---|---|---|
| `figures` | `- Label: 62 % — caption` | label, value (a number with its unit: `62 %`, `14 of 37`), optional caption |
| `timeline` | `- Phase: 2026-01-15 → 2026-03-01` | label, start (optional), due |
| `list` (written) | `- Role: Person`, split at the first colon | label, value |
| `table` | a markdown pipe table; a typed `|` is written `\|` | header cells, body cells |
| `milestones` | `- Label: 2026-11-20` or `- Label: 2026-11-20 — done` | label, date, done (AD-etat-projet-2) |
| `risks` | `- Label: High — Marc` | label, level `High\|Medium\|Low`, owner optional |

The codecs are four, written once in the shell (`editor/blockform/`): `label-value-caption`,
`label-range`, `label-value` and `table`. A line a codec cannot read is kept with its index and
written back where it was (AD-forms-2). A written `list` row opens nothing, has nothing to
`pull` and no status to `closed` by: that asymmetry comes from the data.

## What a block is handed

A block component receives its `path` (the LOGICAL path, carrying no trace of which store holds
the file), `store` (a qualifier, never joined to the path), `fields` (the page's frontmatter), and
on `flow` blocks `items`, the body's list items as plain text one per item. Not the markdown, not
a node tree, not a revision: a block owns the reading posture, writing stays where it is.

## Resolving a block name across plugins

A name may be claimed by several plugins and nothing makes them agree on what it holds. A
written `from=` decides. Absent, resolution walks the plugins that define the name, nearest
first: (1) the app of the page's domain (`ownerOf`, deepest declaration wins); (2) `feature`
plugins in the instance's declared order, skipped when the core defines the name; (3) the core's
`VOCABULARY`; (4) a foreign app, reachable only when nobody nearer defines the name. A
redefinition is bounded to its domain, a definition never is: an app's own block (`checklist`)
works on any page while its redefinition of a core name stays in its domain. A block that must
work everywhere ships as a `feature`. `tool` plugins contribute no vocabulary. The core is the
default, not the winner; moving a page between domains changes how it looks.

Three consequences are the contract: **a body is always carried**, even where it is not drawn
(the editor keeps it); **a mismatch is a warning and a visible notice on the block**, never a
locked page; the page-level rule for the page `type` keeps its own app > feature > core ranking.
`validate.ts` takes the page's domain, `Reader.tsx` always hands the body over and the renderer
decides whether to draw it or show a notice, and the editor rebuilds its node set per page.

A page `type` that a plugin claims is drawn by its `layouts` module: the claim is data the server
reads, the drawing is code. A layout owns the READING posture, never the document (the pencil
still opens the markdown), and composes with the body (it is handed the rendered page as
`children`). A type nobody claims, or whose plugin is off, falls through to the ordinary reader.

## Validation and diagnostics

An unknown or malformed block never causes a hard refusal and never a silent rewrite: it
produces a **diagnostic**, and the page opens read-only (AD-25: a refusal loses the file, a
silent rewrite loses the content). A `Diagnostic` is `{severity, message, code?, args?, line?,
block?}`; the English `message` is the wire's, the 422 body and the agent read it. The `code`s
are `unknown-block`, `no-content`, `no-content-disputed`, `needs-content`,
`needs-content-disputed`, `attribute-required`, `attribute-value`, `attribute-unknown`, and the
four container codes `container-depth`, `columns-count`, `columns-content`,
`col-outside-columns`. `args` hold the block name, key, value and accepted values, all author
data and never translated. The shell draws `t(<English template>)` filled from `args`; in English
the sentence is the server's byte for byte, and a diagnostic with no known code (a plugin's) is
drawn as received. For example `Block ":::note" needs content.` reads
`Le bloc « :::note » a besoin de contenu.` in French.

## What the index says about blocks

`GET /api/pages/index` answers for every page at once, so it carries digests, never bodies:

- one boolean per entry beside `finished`, whether the page has a body, so a list can mark the
  rows that carry an explanation without a request per row;
- `blocks`: for each `:::content{type=…}` a page carries, a bounded digest of its text keyed by
  that type (truncated, first occurrence wins, `content` only), which `:::list` reads through
  `pull=content:etat` and draws as the row's description.

`:::list{source=files}` lists the files of the page's folder and its `assets/`, by the rule of
`/api/files?page=…`, placed where the author writes it; `depth=subtree` widens it to everything
below the folder, `type` filters by file kind, and `view=cards` is the contact sheet. The strip
under a page leaves out what a files list in the body shows. A plugin that has something to
list read-only extends the accepted values of `source`; where that plugin is off the value is
unknown, shown as a visible notice with the body kept.

## Writing a page looks like reading it

In the editor each `:::` block is a node view wearing the reader's own classes, so one stylesheet
draws both. Prose blocks (`content`, `callout`, `gallery`, `table`) keep their body editable in
place; data blocks show what the reader draws, from the same component, and switch to their raw
lines on a click. `w` bands share lines on the editing surface as on the page. A block is set up
where it sits: a `settings` control opens E-6, a form drawn from the block's declared attributes
plus the reserved ones; an emptied field is an attribute removed; the slash menu offers every
block, including those with a required attribute, and opens its settings. Crepe's `reset.css`
sits in a cascade layer so any unlayered rule beats it; a stray empty paragraph (`<br />`) is
dropped on parse and drawn as nothing; "changed" compares the texts as they would be stored, so
an untouched page is not saved. Crepe's block handle serves the page's text only (lists and
headings inside a block are on the selection toolbar); a block is moved from its own bar
(AD-34).

## Variants and forms

A variant is a value of `view` (AD-35): `figures` = `tiles` | `inline`; `list` = `rows` |
`cards` | `chips`; `timeline` = `bars` | `list`; `progress` = `tiles` | `bar`; `milestones` =
`list` | `cards`; `risks` = `table` | `cards`. The other core blocks have one drawing. A block's
`fields` (AD-forms-1) is `{columns: [{key, kind: text|number|date|link, label, required?}],
line: label-value-caption | label-range | label-value | table}`; `figures` is label (required),
value (kind `number`), caption; `timeline` label, start, due (required); written `list` label,
value; `table` header and body cells with add and remove for rows and columns. Cards are `list`
rows in `view=cards`.
