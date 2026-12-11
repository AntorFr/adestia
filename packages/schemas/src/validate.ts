/**
 * Manifest validation — the loud refusal.
 *
 * The predecessor's rule, kept because it was right: a plugin you believe is
 * loaded but is not costs far more than one that is refused out loud. Every
 * refusal here names the field and says what was expected.
 *
 * Hand-written rather than driven by a JSON Schema runtime: the contract is
 * small and the error messages ARE the product — a plugin author reads them at
 * 2am. When external tooling needs a JSON Schema, it will be emitted from these
 * definitions rather than maintained beside them; one source of truth, always.
 */

import {
  GALLERY_COLUMN_KINDS,
  GALLERY_LINE_FORMATS,
  PLUGIN_KINDS,
  PLUGIN_SCHEMA_VERSION,
  type PluginGalleryColumn,
  type PluginGalleryEntry,
  type PluginGalleryFields,
  type PluginGalleryText,
  type PluginGalleryView,
  type PluginManifest,
} from './plugin.js'
import { SKIN_SCHEMA_VERSION, type SkinManifest } from './skin.js'

export interface ValidationIssue {
  readonly field: string
  readonly message: string
}

export class ManifestError extends Error {
  constructor(
    readonly what: string,
    readonly issues: readonly ValidationIssue[],
  ) {
    super(
      `Invalid ${what}:\n` + issues.map((i) => `  - ${i.field}: ${i.message}`).join('\n'),
    )
    this.name = 'ManifestError'
  }
}

type Raw = Record<string, unknown>

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function checkString(raw: Raw, field: string, issues: ValidationIssue[], required: boolean): void {
  const value = raw[field]
  if (value === undefined) {
    if (required) issues.push({ field, message: 'is required' })
    return
  }
  if (typeof value !== 'string' || value.length === 0) {
    issues.push({ field, message: 'must be a non-empty string' })
  }
}

function checkStringArray(raw: Raw, field: string, issues: ValidationIssue[]): void {
  const value = raw[field]
  if (value === undefined) return
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || v.length === 0)) {
    issues.push({ field, message: 'must be an array of non-empty strings' })
  }
}

/**
 * Relative, inside the folder, and not a URL. A manifest path is dereferenced
 * by the server and served to browsers; traversal here would be a file-read
 * primitive handed to whoever can drop a folder.
 */
function checkRelativePath(
  raw: Raw,
  field: string,
  issues: ValidationIssue[],
  folderWord = 'extension folder',
): void {
  const value = raw[field]
  if (value === undefined) return
  if (typeof value !== 'string' || value.length === 0) {
    issues.push({ field, message: 'must be a non-empty string' })
    return
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    issues.push({ field, message: 'must be a relative path, not a URL' })
    return
  }
  if (value.startsWith('/')) {
    issues.push({ field, message: `must be relative to the ${folderWord}` })
    return
  }
  if (value.split('/').includes('..')) {
    issues.push({ field, message: `must not escape the ${folderWord} ("..")` })
  }
}

/** A gallery sentence: a non-empty string, or `{en, fr?}` with non-empty strings. */
function checkGalleryText(raw: Raw, key: string, field: string, issues: ValidationIssue[]): void {
  const value = raw[key]
  const at = `${field}.${key}`
  if (value === undefined) {
    issues.push({ field: at, message: 'is required' })
  } else if (typeof value === 'string') {
    if (value.length === 0) issues.push({ field: at, message: 'must be a non-empty string' })
  } else if (isObject(value)) {
    if (typeof value['en'] !== 'string' || value['en'].length === 0) {
      issues.push({ field: at, message: 'must have a non-empty "en"' })
    }
    if (value['fr'] !== undefined && (typeof value['fr'] !== 'string' || value['fr'].length === 0)) {
      issues.push({ field: at, message: '"fr" must be a non-empty string' })
    }
  } else {
    issues.push({ field: at, message: 'must be a string or an {en, fr} pair' })
  }
}

function galleryText(value: unknown): PluginGalleryText | undefined {
  if (typeof value === 'string') return value.length > 0 ? value : undefined
  if (!isObject(value) || typeof value['en'] !== 'string' || value['en'].length === 0) return undefined
  const fr = value['fr']
  if (fr === undefined) return { en: value['en'] }
  return typeof fr === 'string' && fr.length > 0 ? { en: value['en'], fr } : undefined
}

/**
 * A `fields` declaration as the shell may read it, or undefined.
 *
 * Never an error: a plugin written for a shell with more line formats must
 * still load on this one, and simply gets no form (AD-forms-1).
 */
function readGalleryFields(raw: unknown): PluginGalleryFields | undefined {
  if (!isObject(raw)) return undefined
  const line = (GALLERY_LINE_FORMATS as readonly unknown[]).find((one) => one === raw['line'])
  if (line === undefined) return undefined
  const given = raw['columns']
  if (!Array.isArray(given)) return undefined
  const columns: PluginGalleryColumn[] = []
  const seen = new Set<string>()
  for (const one of given as unknown[]) {
    if (!isObject(one)) return undefined
    const key = one['key']
    const kind = (GALLERY_COLUMN_KINDS as readonly unknown[]).find((k) => k === one['kind'])
    const label = galleryText(one['label'])
    if (typeof key !== 'string' || !/^[a-z][A-Za-z0-9_-]*$/.test(key) || seen.has(key)) return undefined
    if (kind === undefined || label === undefined) return undefined
    if (one['required'] !== undefined && typeof one['required'] !== 'boolean') return undefined
    seen.add(key)
    columns.push({
      key,
      kind: kind as PluginGalleryColumn['kind'],
      label,
      ...(one['required'] === true ? { required: true } : {}),
    })
  }
  if (columns.length === 0 && line !== 'table') return undefined
  return { columns, line: line as PluginGalleryFields['line'] }
}

/** A `view` declaration as the shell may read it, or undefined. */
function readGalleryView(raw: unknown): PluginGalleryView | undefined {
  if (!isObject(raw) || !Array.isArray(raw['values'])) return undefined
  const values = raw['values'] as unknown[]
  if (values.length < 2 || !values.every((v) => typeof v === 'string' && /^[a-z][a-z0-9-]*$/.test(v))) return undefined
  if (new Set(values).size !== values.length) return undefined
  if (typeof raw['default'] !== 'string' || !values.includes(raw['default'])) return undefined
  return { values: values as string[], default: raw['default'] }
}

/** The entry with `fields` and `view` reduced to what is readable. */
function readGalleryEntry(entry: Raw): PluginGalleryEntry {
  const { fields, view, ...rest } = entry
  const readFields = readGalleryFields(fields)
  const readView = readGalleryView(view)
  return {
    ...(rest as unknown as PluginGalleryEntry),
    ...(readFields ? { fields: readFields } : {}),
    ...(readView ? { view: readView } : {}),
  }
}

function checkSchemaVersion(
  raw: Raw,
  expected: number,
  issues: ValidationIssue[],
): void {
  const value = raw['schemaVersion']
  if (value === undefined) {
    issues.push({ field: 'schemaVersion', message: `is required (expected ${expected})` })
    return
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    issues.push({ field: 'schemaVersion', message: 'must be an integer' })
    return
  }
  if (value !== expected) {
    // Refused, never loaded sideways: a manifest from another era is a
    // different contract, and guessing which fields still mean the same thing
    // is how silent breakage starts.
    issues.push({
      field: 'schemaVersion',
      message: `is ${value}, this build understands ${expected}`,
    })
  }
}

/**
 * @param folderName the directory the manifest was found in. The folder wins:
 *   an `id` claiming otherwise is refused rather than silently re-mapped.
 */
/** The controls a declared field may ask for — mirrors the content engine's `FieldKind`. */
const FIELD_KINDS: readonly string[] = ['text', 'choice', 'tags', 'date', 'number', 'icon', 'reference']

export function parsePluginManifest(input: unknown, folderName: string): PluginManifest {
  const issues: ValidationIssue[] = []
  if (!isObject(input)) {
    throw new ManifestError(`plugin manifest for "${folderName}"`, [
      { field: '(root)', message: 'must be a JSON object' },
    ])
  }

  checkSchemaVersion(input, PLUGIN_SCHEMA_VERSION, issues)
  checkString(input, 'id', issues, true)
  checkString(input, 'description', issues, true)
  checkString(input, 'version', issues, false)

  if (typeof input['id'] === 'string' && input['id'] !== folderName) {
    issues.push({
      field: 'id',
      message: `is "${String(input['id'])}" but the folder is "${folderName}"`,
    })
  }

  const kind = input['kind']
  if (kind === undefined) {
    issues.push({ field: 'kind', message: 'is required' })
  } else if (typeof kind !== 'string' || !(PLUGIN_KINDS as readonly string[]).includes(kind)) {
    // An unknown kind does not fall back to a default: a plugin whose
    // activation rule nobody knows is a plugin nobody can reason about.
    issues.push({
      field: 'kind',
      message: `must be one of ${PLUGIN_KINDS.join(', ')}`,
    })
  }

  for (const field of ['view', 'blocks', 'chrome', 'api', 'setup']) {
    checkRelativePath(input, field, issues, 'plugin folder')
  }
  for (const field of ['styles', 'bin', 'skills', 'agents', 'types', 'absorbs', 'secrets', 'mcpAccess', 'dataFiles']) {
    checkStringArray(input, field, issues)
  }
  for (const [index, agent] of (Array.isArray(input['agents']) ? input['agents'] : []).entries()) {
    // Read by the server and written into the workspace: the same traversal
    // a style path is held to, and a definition is markdown, nothing else.
    if (typeof agent !== 'string') continue
    checkRelativePath({ [`agents[${index}]`]: agent }, `agents[${index}]`, issues, 'plugin folder')
    if (!agent.endsWith('.md')) {
      issues.push({ field: `agents[${index}]`, message: 'must name a markdown file (`.md`)' })
    }
  }
  for (const [index, pattern] of (Array.isArray(input['dataFiles']) ? input['dataFiles'] : []).entries()) {
    // A pattern is matched against paths inside a folder, never dereferenced,
    // but one that could not match inside the folder is a mistake to refuse.
    if (typeof pattern === 'string') {
      checkRelativePath({ [`dataFiles[${index}]`]: pattern }, `dataFiles[${index}]`, issues, 'folder')
    }
  }
  for (const [index, style] of (Array.isArray(input['styles']) ? input['styles'] : []).entries()) {
    if (typeof style === 'string') {
      checkRelativePath({ [`styles[${index}]`]: style }, `styles[${index}]`, issues, 'plugin folder')
    }
  }

  for (const [index, name] of (Array.isArray(input['secrets']) ? input['secrets'] : []).entries()) {
    // Shaped like the environment variable it is: a manifest that asked for
    // `../../etc/passwd` or `PATH` would be asking for something else
    // entirely, and the refusal has to come before anyone reads the value.
    if (typeof name === 'string' && !/^[A-Z][A-Z0-9_]{0,63}$/.test(name)) {
      issues.push({
        field: `secrets[${index}]`,
        message: `"${name}" is not a secret name (A-Z, digits and underscores)`,
      })
    }
  }

  const vocabulary = input['vocabulary']
  if (vocabulary !== undefined) {
    if (!isObject(vocabulary)) {
      issues.push({ field: 'vocabulary', message: 'must be an object of block specs, by name' })
    } else {
      for (const [name, spec] of Object.entries(vocabulary)) {
        const field = `vocabulary.${name}`
        // The name becomes `:::name{…}` in every page of the instance, so it
        // is held to what a directive can actually spell — a manifest that
        // declared "mon bloc" would produce a block no page could ever write.
        if (!/^[a-z][a-z0-9-]*$/.test(name)) {
          issues.push({ field, message: 'is not a block name (lowercase, digits and dashes)' })
        }
        if (!isObject(spec)) {
          issues.push({ field, message: 'must be an object' })
          continue
        }
        checkString(spec, 'description', issues, true)
        if (!['flow', 'empty', 'optional'].includes(spec['content'] as string)) {
          issues.push({
            field: `${field}.content`,
            message: 'must be "flow", "empty" or "optional"',
          })
        }
        const attributes = spec['attributes']
        if (attributes !== undefined && !isObject(attributes)) {
          issues.push({ field: `${field}.attributes`, message: 'must be an object' })
        }
      }
    }
  }

  const gallery = input['gallery']
  if (gallery !== undefined) {
    if (!isObject(gallery)) {
      issues.push({ field: 'gallery', message: 'must be an object of gallery records, by block name' })
    } else {
      for (const [name, entry] of Object.entries(gallery)) {
        const field = `gallery.${name}`
        if (!/^[a-z][a-z0-9-]*$/.test(name)) {
          issues.push({ field, message: 'is not a block name (lowercase, digits and dashes)' })
        }
        if (!isObject(entry)) {
          issues.push({ field, message: 'must be an object' })
          continue
        }
        for (const key of ['name', 'line'] as const) checkGalleryText(entry, key, field, issues)
        const sub: ValidationIssue[] = []
        checkString(entry, 'image', sub, true)
        checkRelativePath(entry, 'image', sub)
        checkString(entry, 'group', sub, true)
        for (const i of sub) issues.push({ field: `${field}.${i.field}`, message: i.message })
      }
    }
  }

  const templates = input['templates']
  if (templates !== undefined) {
    if (!Array.isArray(templates)) {
      issues.push({ field: 'templates', message: 'must be an array of paths under templates/' })
    } else {
      for (const [index, path] of templates.entries()) {
        const field = `templates[${index}]`
        if (typeof path !== 'string') {
          issues.push({ field, message: 'must be a string' })
        } else if (!/^templates\/[^/\\]+\.md$/.test(path) || path.startsWith('templates/.')) {
          issues.push({ field, message: 'must be a markdown file directly under templates/ (templates/<name>.md)' })
        }
      }
    }
  }

  const creations = input['creations']
  if (creations !== undefined) {
    if (!Array.isArray(creations)) {
      issues.push({ field: 'creations', message: 'must be an array of creation entries' })
    } else {
      for (const [index, entry] of creations.entries()) {
        const field = `creations[${index}]`
        if (!isObject(entry)) {
          issues.push({ field, message: 'must be an object' })
          continue
        }
        const named = typeof entry['id'] === 'string' && entry['id'].length > 0 ? ` (entry "${entry['id']}")` : ''
        const sub: ValidationIssue[] = []
        checkString(entry, 'id', sub, true)
        for (const key of ['label', 'line'] as const) {
          const texts: ValidationIssue[] = []
          checkGalleryText(entry, key, '', texts)
          for (const t of texts) sub.push({ field: t.field.replace(/^\./, ''), message: t.message })
        }
        checkString(entry, 'icon', sub, false)
        const where = entry['where']
        if (where !== undefined && (!Array.isArray(where) || where.some((w) => w !== 'home' && w !== 'folder'))) {
          sub.push({ field: 'where', message: 'must be an array of "home" and "folder"' })
        }
        const action = entry['action']
        if (action === undefined) {
          sub.push({ field: 'action', message: 'is required' })
        } else if (!isObject(action)) {
          sub.push({ field: 'action', message: 'must be an object' })
        } else if ('folder' in action) {
          sub.push({ field: 'action', message: 'must not be { folder: true }: that action belongs to the core' })
        } else if (
          typeof action['template'] !== 'string' ||
          !/^templates\/[^/\\]+\.md$/.test(action['template']) ||
          action['template'].startsWith('templates/.')
        ) {
          sub.push({ field: 'action', message: 'must be { template: "templates/<name>.md" }' })
        }
        for (const i of sub) issues.push({ field: `${field}.${i.field}`, message: `${i.message}${named}` })
      }
      const seen = new Set<string>()
      for (const [index, entry] of creations.entries()) {
        const id = isObject(entry) ? entry['id'] : undefined
        if (typeof id !== 'string' || id.length === 0) continue
        if (seen.has(id)) issues.push({ field: `creations[${index}].id`, message: `is used twice (entry "${id}")` })
        seen.add(id)
      }
    }
  }

  const fields = input['fields']
  if (fields !== undefined) {
    if (!isObject(fields)) {
      issues.push({ field: 'fields', message: 'must be an object of field specs, by page type' })
    } else {
      const claimed = new Set(Array.isArray(input['types']) ? (input['types'] as unknown[]) : [])
      for (const [type, specs] of Object.entries(fields)) {
        // Describing a type you do not claim IS claiming it, and the claim is
        // what lets discovery catch two plugins reaching for one word. Refused
        // by name rather than quietly merged.
        if (!claimed.has(type)) {
          issues.push({
            field: `fields.${type}`,
            message: `describes a type this plugin does not claim — add "${type}" to "types"`,
          })
        }
        if (!isObject(specs)) {
          issues.push({ field: `fields.${type}`, message: 'must be an object of field specs, by key' })
          continue
        }
        for (const [key, spec] of Object.entries(specs)) {
          const field = `fields.${type}.${key}`
          if (!isObject(spec)) {
            issues.push({ field, message: 'must be an object' })
            continue
          }
          checkString(spec, 'label', issues, true)
          if (!FIELD_KINDS.includes(spec['kind'] as string)) {
            issues.push({ field: `${field}.kind`, message: `must be one of ${FIELD_KINDS.join(', ')}` })
          }
          // A reference with nothing to point at is a menu with no entries.
          if (spec['kind'] === 'reference' && typeof spec['of'] !== 'string') {
            issues.push({
              field: `${field}.of`,
              message: 'is required for a reference — name the type that answers',
            })
          }
        }
      }
    }
  }

  if (input['tile'] !== undefined) {
    if (!isObject(input['tile'])) {
      issues.push({ field: 'tile', message: 'must be an object' })
    } else {
      checkString(input['tile'], 'label', issues, true)
    }
  }

  const servers = input['mcpServers']
  if (servers !== undefined) {
    if (!Array.isArray(servers)) {
      issues.push({ field: 'mcpServers', message: 'must be an array' })
    } else {
      for (const [index, server] of servers.entries()) {
        const field = `mcpServers[${index}]`
        if (!isObject(server)) {
          issues.push({ field, message: 'must be an object' })
          continue
        }
        checkString(server, 'name', issues, true)
        if (server['command'] === undefined && server['url'] === undefined) {
          issues.push({ field, message: 'needs either "command" (stdio) or "url" (http)' })
        }
      }
    }
  }

  if (issues.length > 0) {
    throw new ManifestError(`plugin manifest for "${folderName}"`, issues)
  }
  const given = input['gallery']
  if (isObject(given)) {
    const read: Record<string, PluginGalleryEntry> = {}
    for (const [name, entry] of Object.entries(given)) read[name] = readGalleryEntry(entry as Raw)
    return { ...input, gallery: read } as unknown as PluginManifest
  }
  return input as unknown as PluginManifest
}

export function parseSkinManifest(input: unknown, folderName: string): SkinManifest {
  const issues: ValidationIssue[] = []
  if (!isObject(input)) {
    throw new ManifestError(`skin manifest for "${folderName}"`, [
      { field: '(root)', message: 'must be a JSON object' },
    ])
  }

  checkSchemaVersion(input, SKIN_SCHEMA_VERSION, issues)
  checkString(input, 'id', issues, true)
  checkString(input, 'description', issues, true)

  if (typeof input['id'] === 'string' && input['id'] !== folderName) {
    issues.push({
      field: 'id',
      message: `is "${String(input['id'])}" but the folder is "${folderName}"`,
    })
  }

  for (const field of ['module', 'styles', 'icon', 'manifest']) {
    checkRelativePath(input, field, issues, 'skin folder')
  }

  const scheme = input['scheme']
  if (scheme !== undefined && scheme !== 'light' && scheme !== 'dark' && scheme !== 'auto') {
    // Refused rather than defaulted: a skin that believes it declared "dark"
    // and silently got "auto" is a skin whose colours look wrong on half the
    // machines that open it.
    issues.push({ field: 'scheme', message: 'must be "light", "dark" or "auto"' })
  }

  if (issues.length > 0) {
    throw new ManifestError(`skin manifest for "${folderName}"`, issues)
  }
  return input as unknown as SkinManifest
}
