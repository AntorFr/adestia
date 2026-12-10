/**
 * The plugin manifest — `adestia-plugin.json`, schema version 1.
 *
 * Shaped by two things: the predecessor's six lived plugin classes (content
 * contract, API-only tool, full app, heavy chrome capability with a lazy
 * decoder, MCP provider, skin-adjacent), and spike 2, which proved what a
 * runtime ESM loader actually needs — a manifest that DECLARES its facets
 * rather than a build that scans filenames.
 *
 * Everything here is declared data. The shell reads it before importing a
 * single line of plugin code, so it can refuse what it cannot honour.
 */

export const PLUGIN_SCHEMA_VERSION = 1

/** When a plugin is active. Presence in a folder is never enough. */
export const PLUGIN_KINDS = [
  /** Always active: what every agent must have (a writing contract, a body capability). */
  'core',
  /** Active when its id is listed in the instance's `apps`: a tile, a route. */
  'app',
  /** Active when listed in `features`: a control in the composer or settings. */
  'feature',
  /** Active when listed in `tools`: an agent capability with no UI at all. */
  'tool',
] as const

export type PluginKind = (typeof PLUGIN_KINDS)[number]

/** A launcher tile. A view without one is legitimate — a detail screen. */
export interface PluginTile {
  /** In English, translated by the plugin's own `words` — see `PluginFieldSpec.label`. */
  readonly label: string
  /** An emoji, shown on the tile's plate. */
  readonly icon?: string
  /**
   * A drawn glyph from the SHELL's closed set (`ic:todo`, `ic:shop`), taking
   * precedence over `icon`. Named rather than carried: a manifest is data,
   * and raw SVG in one would make every plugin folder an injection surface
   * for the launcher screen.
   */
  readonly glyph?: string
  /**
   * A named hue from the base table (`rouge`, `emeraude`…) — the tile's
   * colour: its top bar, its plate, its hot chips. A name, never a hex, for
   * the same reason pages declare `couleur:` by name — the skin decides what
   * the name means.
   */
  readonly hue?: string
  readonly route?: string
}

/** One attribute of a contributed block. Mirrors the core's own `AttributeSpec`. */
export interface PluginBlockAttribute {
  readonly required?: boolean
  /** Closed set of accepted values. Absent means any non-empty string. */
  readonly values?: readonly string[]
  readonly default?: string
}

/**
 * One block a plugin adds to the closed vocabulary.
 *
 * Declared HERE — in data — rather than inside the `blocks` module, and that
 * placement is the whole design. The server has to know a block's name, its
 * shape and whether it takes a body: it answers `editable` on every page read
 * and refuses a save that breaks the vocabulary. It cannot learn any of that
 * from a module written for a browser. So the manifest carries the SPEC and
 * the module carries only what a manifest cannot hold — the component that
 * draws it. One declaration, two readers, nothing restated.
 */
export interface PluginBlockSpec {
  /**
   * `flow` holds nested markdown, `empty` IS its attributes, `optional`
   * takes a body when the body is its data and none when it queries for it
   * — one rendering, two provenances (see `BlockContent` in the content
   * engine, which holds the bar for reaching for the third).
   */
  readonly content: 'flow' | 'empty' | 'optional'
  /** In English; shown in the editor's settings panel, and translated by the
   * plugin's own `words` — see `PluginFieldSpec.label`. */
  readonly description: string
  readonly attributes?: Readonly<Record<string, PluginBlockAttribute>>
}

/** A sentence in English, or in each language the author wrote it in. */
export type PluginGalleryText = string | { readonly en: string; readonly fr?: string }

/**
 * How one block shows in the gallery (E-34) — declared data, like the rest.
 *
 * Keyed by block name in `PluginManifest.gallery`; `blocks` stays the path of
 * the rendering module and `vocabulary` the grammar, so nothing is renamed.
 * `fields` (the typed columns of the block's lines, AD-forms-1) and `view` (its
 * variants, AD-35) are read when well formed and dropped, never refused, when
 * not: a `fields` naming a line format the shell has no codec for simply gives
 * no form.
 */
export interface PluginGalleryEntry {
  /** What the card is called. */
  readonly name: PluginGalleryText
  /** One line saying what the block is for. */
  readonly line: PluginGalleryText
  /** A small picture, relative to the plugin folder, served as its other static files. */
  readonly image: string
  /** `Text`, `Data`, `Layout`, `Project`, or the plugin's own name. */
  readonly group: string
  /** The block's form: its columns and the line format they are written in. */
  readonly fields?: PluginGalleryFields
  /** The block's variants: the closed set of values of its `view` attribute. */
  readonly view?: PluginGalleryView
}

/** The line formats that exist, one codec each in the shell (AD-forms-1, AD-etat-projet-2). */
export const GALLERY_LINE_FORMATS = [
  'label-value-caption',
  'label-range',
  'label-value',
  'table',
  'label-date-done',
  'label-level-owner',
] as const
export type PluginGalleryLine = (typeof GALLERY_LINE_FORMATS)[number]

export const GALLERY_COLUMN_KINDS = ['text', 'number', 'date', 'link', 'check', 'choice'] as const
type PluginGalleryColumnKind = (typeof GALLERY_COLUMN_KINDS)[number]

export interface PluginGalleryColumn {
  readonly key: string
  readonly kind: PluginGalleryColumnKind
  readonly label: PluginGalleryText
  readonly required?: boolean
}

export interface PluginGalleryFields {
  /** Empty for `table`, whose columns are the ones the written table has. */
  readonly columns: readonly PluginGalleryColumn[]
  readonly line: PluginGalleryLine
}

export interface PluginGalleryView {
  /** The variants; at least two. */
  readonly values: readonly string[]
  /** The value that is never written without the user choosing it. */
  readonly default: string
}

/**
 * One frontmatter field a plugin's own code reads, for a type it claims.
 *
 * The task app knows what a task carries — `due`, `start`, `pri` — and the
 * core does not, nor should it. Until this key existed that knowledge was
 * written in prose, in the plugin's authoring skill: perfect for the agent
 * and unreadable by a form, so a person editing the same page got raw YAML
 * while the agent got a table. One declaration, two readers.
 *
 * Mirrors the core's own `FieldSpec` (see the content engine) minus the two
 * things a manifest cannot decide: the key, which is the entry's name, and
 * the group, which is always the plugin.
 */
export interface PluginFieldSpec {
  readonly kind: 'text' | 'choice' | 'tags' | 'date' | 'number' | 'icon' | 'reference'
  /**
   * The field's name on screen, in ENGLISH.
   *
   * A manifest is read before a line of the plugin runs, so it cannot be
   * written in the reader's language — and the shell's own table only knows
   * the shell's sentences. The plugin translates it by handing its words over
   * when it loads (`words:` in what a facet's factory returns), which is what
   * makes a French instance say "Échéance" for `Due`. Untranslated, it stays
   * in English, which is the honest failure.
   */
  readonly label: string
  /** One sentence: what it means, and when somebody would set it. Same rule as `label`. */
  readonly help?: string
  /** Values offered before the corpus is consulted. A suggestion, not a rule. */
  readonly values?: readonly string[]
  /** No value outside `values`. Only for a vocabulary the plugin's CODE resolves. */
  readonly closed?: boolean
  /** `reference` only: the `type` of the pages that may answer. */
  readonly of?: string
}

/**
 * An MCP server a plugin brings. Active plugin = wired; inactive = absent.
 * Materialized per driver at the single spawn site (DESIGN → MCP configuration).
 */
export interface PluginMcpServer {
  readonly name: string
  readonly command?: string
  readonly args?: readonly string[]
  readonly url?: string
  readonly env?: Readonly<Record<string, string>>
}

/** One entry a plugin adds to the create list. */
export interface PluginCreation {
  readonly id: string
  readonly label: PluginGalleryText
  readonly line: PluginGalleryText
  /** A name of the shell's closed icon set; an unknown name is drawn as a plain page. */
  readonly icon?: string
  /** Where it is offered; absent means both. */
  readonly where?: readonly ('home' | 'folder')[]
  readonly action: { readonly template: string }
}

export interface PluginManifest {
  readonly schemaVersion: number
  /** Must equal the folder name — the folder wins, a lying manifest is refused. */
  readonly id: string
  readonly kind: PluginKind
  readonly description: string
  readonly version?: string
  /**
   * The bare-specifier contract this plugin was written against (the shell's
   * import map). A plugin importing outside the mapped set fails only at load
   * time, in the browser, with an error its author never saw — spike 2's
   * lesson, hence the pin.
   */
  readonly contract?: number

  /** Front-end facets, all paths relative to the plugin folder. */
  readonly view?: string
  readonly blocks?: string
  readonly chrome?: string
  /**
   * Whole-page layouts: the module drawing pages whose frontmatter `type` this
   * plugin claims in `types`. The claim stays in `types` — where the server can
   * refuse two plugins over one word — and this is only where the drawing is.
   */
  readonly layouts?: string
  readonly styles?: readonly string[]
  readonly tile?: PluginTile

  /**
   * Blocks this plugin adds to the closed vocabulary, by name.
   *
   * Only while it is ACTIVE: turning the plugin off takes the word back out,
   * and a page holding one then opens read-only with a diagnostic naming the
   * block — the honest answer, not a blank where a map used to be.
   *
   * A name the core already owns is a CLAIM, not a collision: resolution
   * decides who draws it where — the domain-owning app inside its domain, a
   * feature only when the page asks with `from=`, the core everywhere else.
   * `packages/content/src/vocabulary.ts` holds the walk; DESIGN.md the rule.
   */
  readonly vocabulary?: Readonly<Record<string, PluginBlockSpec>>

  /**
   * How this plugin's blocks show in the block gallery, by block name.
   *
   * Only while the plugin is ACTIVE, like `vocabulary`. A block with no record
   * still appears, under its identifier.
   */
  readonly gallery?: Readonly<Record<string, PluginGalleryEntry>>

  /**
   * Page seeds this plugin ships (AD-36), as paths under its folder, each
   * `templates/<name>.md`. Absent means none. The seed's own frontmatter
   * (`template:` — name, image, description) is read by the shell from the
   * file, served by the plugin's static route; nothing is restated here.
   */
  readonly templates?: readonly string[]

  /**
   * What this plugin offers to create from the + (AD-37), while it is ACTIVE.
   * Pure data: no code of the plugin runs at the click. `{ folder: true }` is
   * the core's own action and is refused here.
   */
  readonly creations?: readonly PluginCreation[]

  /**
   * Frontmatter `type:` values this plugin's own code dispatches on — e.g. a
   * task app declaring `["tache", "liste"]`.
   *
   * A page's `type` is the busiest convention in the system (it is what turns
   * one query over every page's frontmatter into a todo base for one plugin
   * and a collection for another) and the core enforces nothing about it: two
   * plugins can claim the same word and the failure is silent, a page quietly
   * misread by whichever model built its filter last. Declaring the claim
   * here is what lets discovery catch the collision instead of a person
   * finding it in a screenshot.
   *
   * Absent for a plugin that dispatches some other way — a reserved workspace
   * folder (`planif`), a sibling asset file (`atelier`). A `type` a page
   * merely REFERS to (a collection's `of:`) is the workspace's own
   * vocabulary, not a claim this field makes.
   */
  readonly types?: readonly string[]

  /**
   * The frontmatter fields this plugin reads, BY THE TYPE they belong to.
   *
   * ```json
   * { "fields": { "tache": { "due": { "kind": "date", "label": "Due" } } } }
   * ```
   *
   * Only for a type this plugin CLAIMS in `types`: describing somebody else's
   * type is claiming it, and the whole point of the claim is that discovery
   * can see two plugins reaching for one word. A manifest that does it is
   * refused by name rather than quietly merged.
   *
   * What it buys, and it is the reason the key exists: the page editor draws
   * a guided form from these — a date picker for `due`, the instance's own
   * projects in a list for `projet` — instead of asking a person to type YAML
   * into a file an app will read.
   */
  readonly fields?: Readonly<Record<string, Readonly<Record<string, PluginFieldSpec>>>>

  /**
   * Page folders this plugin's TILE already stands for.
   *
   * The todo app's tile is the todo store; a "Todo" section beside it would
   * be the same thing said twice, and clicking the wrong one is a small
   * betrayal every time. Declared by the plugin because only the plugin
   * knows what its screen covers — and only while it is ACTIVE, so turning
   * it off gives the folder back rather than hiding it forever.
   *
   * A NAME, not a path. It matches wherever that run of folder names sits —
   * `voyages` covers `voyages` and `domaines/voyages` alike, because a plugin
   * cannot know how an operator files things — and it covers everything UNDER
   * the folder, since a tile that stands for a folder stands for its contents.
   * Always at a segment boundary, so `voyages` never absorbs `mes-voyages`.
   */
  readonly absorbs?: readonly string[]

  /**
   * Named secrets this plugin's SERVER SIDE needs — an API key, a token.
   *
   * Declared, never carried: the value lives in the instance's configuration
   * and the core hands it to the plugin's `api` at mount time. A plugin that
   * held its own key would put a credential in a folder anybody can drop in,
   * and would put it there in plain text.
   *
   * Names rather than ownership, which is the other half of the point: two
   * plugins that both need `GOOGLE_MAPS_API_KEY` declare the same name and
   * receive the same value. One key, one place to rotate it, however many
   * consumers.
   *
   * ⚠️ Server side ONLY. A plugin's web code runs in a browser, where a
   * secret is a secret no longer — nothing declared here ever reaches it.
   */
  readonly secrets?: readonly string[]

  /**
   * Names of MCP servers this plugin's SERVER SIDE acts on AS THE PERSON who
   * calls it, on the model of `secrets`: declared, never carried. The core
   * hands its `api` a function `mcpAccess(request, server)` that answers the
   * server's URL and a token minted from the CALLER's own sign-in, only for a
   * name listed here.
   *
   * Not `mcpServers`: that field is the servers a plugin BRINGS (objects with
   * a command or a URL). This one only names servers the instance already
   * has, and it is the frontier — an undeclared server is never reachable.
   *
   * ⚠️ Server side ONLY. No route of the core returns a token.
   */
  readonly mcpAccess?: readonly string[]

  /** Server-side facets. */
  readonly api?: string
  readonly setup?: string
  readonly bin?: readonly string[]

  /** Agent-facing facets. */
  readonly skills?: readonly string[]
  /**
   * Data files this plugin reads, as paths relative to a folder (`*` stands for
   * a run of characters inside one segment): `assets/voyage.json`,
   * `*.parcours.json`. They are not attachments of the folder (AD-41).
   */
  readonly dataFiles?: readonly string[]
  /**
   * Subagent definitions (`./agents/<name>.md`, the engine's own format) that
   * a skill names with `agent:` to run in a fresh context. Delivered as
   * `<id>-<name>`, and the skills of the same plugin that name one are
   * rewritten to match.
   */
  readonly agents?: readonly string[]
  readonly mcpServers?: readonly PluginMcpServer[]
}
