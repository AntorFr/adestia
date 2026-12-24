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
  /** The pin it replaced: the old side of « Voir les changements » (AD-maj-6). */
  readonly from?: string
  /** Programs the update brought (off) or changed (switched off again), by server. */
  readonly programs?: { readonly gained: readonly string[]; readonly changed: readonly string[] }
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

/** Why an update cannot be applied as it stands (AD-maj-2). */
export type LibraryCandidateConflict =
  /** A member the update adds has the name of a file the owner wrote (AD-54): `path` is that file. */
  | { readonly reason: 'name-taken'; readonly member: string; readonly kind: LibraryMemberKind; readonly path: string }
  /** A member another import also reaches would change its bytes (AD-45): `holder` is that import's name, `holderRef` its `<catalogue>/<kind>/<name>`. */
  | {
      readonly reason: 'shared-member'
      readonly member: string
      readonly kind: LibraryMemberKind
      readonly holder: string
      readonly holderRef: string
    }

/** A pending update, stored beside the import, keyed `<catalogue>/<kind>/<name>` (AD-maj-2). */
export interface LibraryCandidate {
  readonly commit: string
  readonly checkedAt: string
  /** Members by name (a member's identity is its kind and its name). */
  readonly added: readonly string[]
  readonly changed: readonly string[]
  readonly removed: readonly string[]
  readonly dependencies: { readonly arrive: readonly string[]; readonly leave: readonly string[] }
  readonly programs: { readonly gained: readonly string[]; readonly changed: readonly string[] }
  readonly conflicts: readonly LibraryCandidateConflict[]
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

/** A component by identity. */
export interface LibraryRef {
  readonly catalogue: string
  readonly kind: LibraryComponentKind
  readonly name: string
}

/** An owner's file that names or is named by a component (never installed, never rewritten). */
export interface LibraryOwnerFile {
  readonly path: string
  readonly name: string
  readonly kind: 'skill' | 'agent'
}

/**
 * Where a link ends (AD-dependances-2): `present` an import holds it, `conflict`
 * an owner's file holds the name and a catalogue offers it too, `yours` the
 * owner's file alone, `arrive` a catalogue offers it (a preview, or what a pass
 * is about to install), `missing` nothing can be placed.
 */
type LibraryTreeState = 'present' | 'conflict' | 'yours' | 'arrive' | 'missing'

/** Which declared link a node comes from. */
type LibraryLinkVia = 'dependencies' | 'skills' | 'agent'

export interface LibraryTreeNode {
  /** The kind of the link: `plugin` (`dependencies`), `skill` (`skills:`), `agent` (`agent:`). */
  readonly kind: 'plugin' | 'skill' | 'agent'
  readonly name: string
  readonly state: LibraryTreeState
  /** Only shown, never resolved. */
  readonly version?: string
  readonly via: LibraryLinkVia
  /** The component the link resolved to (`present`, `arrive`). */
  readonly component?: LibraryRef
  /** The owner's file (`yours`, `conflict`). */
  readonly file?: LibraryOwnerFile
  /** The plugin the member was found in, when the link named a member. */
  readonly inPlugin?: string
  /** `not-offered`, `name-taken`, `deferred`, or the words of a failed installation. */
  readonly reason?: string
  /** Already on the path from the root: drawn once more, without children. */
  readonly cycle?: boolean
  readonly children: readonly LibraryTreeNode[]
}

/** What a pass did (AD-dependances-3). */
export interface LibraryPass {
  readonly installed: readonly LibraryRef[]
  readonly removed: readonly LibraryRef[]
  readonly conflicts: readonly LibraryPassLink[]
  readonly missing: readonly (LibraryPassLink & { readonly reason: string })[]
}

interface LibraryPassLink {
  readonly kind: 'plugin' | 'skill' | 'agent'
  readonly name: string
  /** The component whose link it is. */
  readonly from: LibraryRef
}

/** Who needs a component: an import whose link resolves to it, or an owner's file. */
export type LibraryNeededBy = { readonly component: LibraryRef } | { readonly file: LibraryOwnerFile }

/** Why a dependency stays when its parent goes: an import or an owner's file needs it, or it was there before (`was-there`). */
export type LibraryStayReason = LibraryNeededBy | 'was-there'

/**
 * What removing a component would do (AD-dependances-4), for each answer the
 * sheet offers. `blockedBy` is what refuses the default answer (`keep`): the
 * links of what stays to the component or one of its members.
 */
export interface LibraryRemoval {
  readonly remove: {
    /** The component and the automatic imports nothing else reaches. */
    readonly leaving: readonly LibraryRef[]
    readonly staying: readonly { readonly ref: LibraryRef; readonly because: LibraryStayReason }[]
    /** What refuses this answer. */
    readonly blockedBy: readonly LibraryNeededBy[]
  }
  readonly keep: {
    /** The dependencies that stay, now `requested`. */
    readonly kept: readonly LibraryRef[]
    readonly blockedBy: readonly LibraryNeededBy[]
  }
  readonly blockedBy: readonly LibraryNeededBy[]
}
