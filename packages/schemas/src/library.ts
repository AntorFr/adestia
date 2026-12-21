/**
 * The library's wire and store shapes (AD-plugin-7): what `D/instruction-catalogues.json`
 * holds at schema 2, and what a scan finds in a catalogue. Fields follow
 * `docs/donnees.md`, « What `adestia-bibliotheque` changes ».
 */

export type LibraryComponentKind = 'plugin' | 'skill' | 'agent' | 'instruction'
export type LibraryMemberKind = 'skill' | 'agent' | 'rule' | 'companion'
/** What a lock entry names: a member's file, a shared file, or a file an authorised program runs. */
export type LibraryLockKind = LibraryMemberKind | 'program-file'

/** A declared repository. `token` stays on the server. */
export interface LibraryCatalogue {
  readonly id: string
  readonly repo: string
  readonly ref: string
  readonly token?: string
  /** Install updates by itself (AD-47). */
  readonly autoUpdate: boolean
}

/**
 * Why a member has no landing on this engine (AD-plugin-7): the server gives the
 * code, the web holds the text.
 */
export type LibraryLandingReason =
  | 'codex-incompatible'
  | 'codex-no-targeted-rule'
  | 'no-rule-zone'
  | 'name-taken'

/** What a member does on this engine: a path, or the reason it has none. */
export type LibraryLanding =
  | { readonly path: string }
  | { readonly reason: LibraryLandingReason }

/** A part of a component, computed by the scan (never stored). */
export interface LibraryMember {
  readonly kind: LibraryMemberKind
  readonly name: string
  readonly originPath: string
  readonly landing?: LibraryLanding
}

/** What a scan finds in a catalogue at a commit (computed, never stored). */
export interface LibraryComponent {
  /** `<catalogue>/<kind>/<name>` */
  readonly id: string
  readonly name: string
  readonly kind: LibraryComponentKind
  readonly forms: readonly string[]
  readonly version?: string
  readonly description?: string
  readonly members: readonly LibraryMember[]
  readonly requires: readonly string[]
  readonly programs: readonly LibraryProgramDeclaration[]
  readonly hooks: readonly LibraryHook[]
}

/**
 * A program a component brings (AD-programmes-1): an MCP server it declares,
 * read at the commit scanned. Never landed, never started until authorised.
 */
export interface LibraryProgramDeclaration {
  readonly server: string
  /** The declaration as written in the catalogue (a plain JSON object). */
  readonly declaration: Readonly<Record<string, unknown>>
  /** Catalogue-relative path of the file that declares it. */
  readonly origin: string
  /** sha-256 of the declaration's canonical JSON (keys sorted), as written. */
  readonly sha256: string
  readonly transport: 'stdio' | 'http'
  /** Why Adestia's MCP grammar refuses it; such a program can never be authorised. */
  readonly invalid?: string
}

/** A hook a component declares. Adestia never installs one. */
export interface LibraryHook {
  readonly event: string
  readonly matcher?: string
  readonly command: string
}

/** One landed file. */
export interface LibraryLockEntry {
  readonly file: string
  readonly member: string
  readonly kind: LibraryLockKind
  readonly originPath: string
  readonly landedAt: string
  readonly sha256: string
  readonly rewritten: boolean
  /** A rule whose targeting key was renamed for this engine (AD-regles-3). */
  readonly transform?: 'paths-to-applyTo' | 'applyTo-to-paths'
  /** Another import landed this member's file and holds it: `<catalogue>/<kind>/<name>` (AD-compagnons-4). */
  readonly heldBy?: string
}

/** Why a component cannot be imported, known before the gesture (AD-compagnons-4). */
export type LibraryBlocked =
  | { readonly reason: 'too-large' }
  | {
      readonly reason: 'member-conflict'
      readonly member: { readonly kind: LibraryMemberKind; readonly name: string }
      /** The component that landed the member: `<catalogue>/<kind>/<name>`. */
      readonly holder: string
    }

export interface LibraryProgram {
  readonly server: string
  readonly sha256: string
}

export interface LibraryLastChange {
  readonly commit: string
  readonly added: readonly string[]
  readonly changed: readonly string[]
  readonly removed: readonly string[]
  readonly dependenciesGained: readonly string[]
  readonly dependenciesLost: readonly string[]
  readonly at: string
}

/** What a catalogue's component brought in; stored. */
export interface LibraryImport {
  readonly catalogue: string
  readonly name: string
  readonly kind: LibraryComponentKind
  /** The pin: 40 hex, or empty (« Pin inconnu »). */
  readonly commit: string
  readonly importedAt: string
  readonly form: string
  readonly mark: 'requested' | 'auto'
  readonly lock: readonly LibraryLockEntry[]
  readonly description: string
  readonly programs: readonly LibraryProgram[]
  readonly checkedAt?: string
  readonly upstream: 'present' | 'missing'
  readonly lastChange?: LibraryLastChange
  readonly seenAt?: string
}

/** A pending update, stored beside the import, keyed `<catalogue>/<kind>/<name>`. */
export interface LibraryCandidate {
  readonly commit: string
  readonly checkedAt: string
  readonly added: readonly string[]
  readonly changed: readonly string[]
  readonly removed: readonly string[]
  readonly arrive: readonly string[]
  readonly leave: readonly string[]
  readonly programs: readonly string[]
  readonly conflicts: readonly string[]
}

/** The whole store at schema 2. */
export interface LibraryStoreFile {
  readonly schema: 2
  readonly catalogues: readonly LibraryCatalogue[]
  readonly imports: readonly LibraryImport[]
  readonly candidates: Readonly<Record<string, LibraryCandidate>>
}

/** A catalogue as the browser sees it: the token is reported, never returned. */
export interface LibraryView {
  readonly id: string
  readonly repo: string
  readonly ref: string
  readonly hasToken: boolean
  readonly autoUpdate: boolean
}
