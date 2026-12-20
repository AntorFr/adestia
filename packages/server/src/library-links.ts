/**
 * The three links a component declares, and nothing else (AD-48, AD-dependances-1):
 * a plugin's `dependencies`, an agent's `skills:`, a skill's `agent:`.
 *
 * Pure: it reads a value or a text and gives links back. What it cannot read it
 * ignores and says once through `problem` (the caller logs it once per file); the
 * component stays importable.
 */

import { splitFrontmatter } from './frontmatter.js'

export type LinkKind = 'plugin' | 'skill' | 'agent'
export type LinkVia = 'dependencies' | 'skills' | 'agent'

export interface DeclaredLink {
  readonly kind: LinkKind
  readonly name: string
  readonly marketplace?: string
  /** Kept to be shown, never resolved. */
  readonly version?: string
  readonly via: LinkVia
}

type Problem = (field: string) => void

/** `name` or `name@marketplace`; nothing else is a name. */
function splitName(raw: string): { name: string; marketplace?: string } | undefined {
  const text = raw.trim()
  if (text === '' || /^-?\d+(\.\d+)?$/.test(text) || /[\s{}[\]:,]/.test(text)) return undefined
  const at = text.lastIndexOf('@')
  if (at === -1) return { name: text }
  const name = text.slice(0, at)
  const marketplace = text.slice(at + 1)
  return name === '' || marketplace === '' ? undefined : { name, marketplace }
}

/** A plugin's `dependencies`, as the manifest wrote it. */
export function pluginLinks(value: unknown, problem: Problem): DeclaredLink[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    problem('dependencies')
    return []
  }
  const links: DeclaredLink[] = []
  let bad = false
  for (const item of value) {
    let parsed: { name: string; marketplace?: string } | undefined
    let version: string | undefined
    if (typeof item === 'string') {
      parsed = splitName(item)
    } else if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
      const record = item as Record<string, unknown>
      parsed = typeof record.name === 'string' ? splitName(record.name) : undefined
      if (parsed !== undefined && record.marketplace !== undefined) {
        if (typeof record.marketplace === 'string' && record.marketplace.trim() !== '') {
          parsed = { name: parsed.name, marketplace: record.marketplace.trim() }
        } else {
          parsed = undefined
        }
      }
      if (typeof record.version === 'string' && record.version.trim() !== '') version = record.version.trim()
    }
    if (parsed === undefined) {
      bad = true
      continue
    }
    links.push({
      kind: 'plugin',
      name: parsed.name,
      ...(parsed.marketplace !== undefined ? { marketplace: parsed.marketplace } : {}),
      ...(version !== undefined ? { version } : {}),
      via: 'dependencies',
    })
  }
  if (bad) problem('dependencies')
  return dedupe(links)
}

function unquote(raw: string): string {
  const text = raw.trim()
  const quoted = /^(["'])(.*)\1$/.exec(text)
  return quoted ? (quoted[2] as string).trim() : text
}

/** The names a field holds: inline list, comma-separated string, or block list. `undefined` when unreadable. */
function fieldNames(lines: readonly string[], index: number, value: string, many: boolean): string[] | undefined {
  const inline = value.replace(/\s+#.*$/, '').trim()
  if (inline === '') {
    const out: string[] = []
    for (let next = index + 1; next < lines.length; next += 1) {
      const line = lines[next] as string
      if (line.trim() === '') continue
      const item = /^\s+-\s*(.*)$/.exec(line)
      if (!item) {
        if (/^\s/.test(line)) return undefined // a nested structure
        break
      }
      out.push(unquote((item[1] as string).replace(/\s+#.*$/, '')))
    }
    return many ? out : undefined
  }
  if (/^[|>{]/.test(inline)) return undefined
  if (inline.startsWith('[')) {
    if (!inline.endsWith(']')) return undefined
    return many ? inline.slice(1, -1).split(',').map(unquote) : undefined
  }
  if (!many) return [unquote(inline)]
  return inline.split(',').map(unquote)
}

/**
 * What a landed or catalogue file links to: an agent reads `skills:`, a skill
 * reads `agent:`; the other kind of file links to nothing.
 */
export function memberLinks(memberKind: 'skill' | 'agent', markdown: string, problem: Problem): DeclaredLink[] {
  const { head } = splitFrontmatter(markdown)
  if (head === undefined) return []
  const field = memberKind === 'agent' ? 'skills' : 'agent'
  const via: LinkVia = memberKind === 'agent' ? 'skills' : 'agent'
  const kind: LinkKind = memberKind === 'agent' ? 'skill' : 'agent'
  const lines = head.split(/\r?\n/)
  const links: DeclaredLink[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const match = new RegExp(`^${field}:(.*)$`).exec(lines[index] as string)
    if (!match) continue
    const names = fieldNames(lines, index, match[1] as string, memberKind === 'agent')
    if (names === undefined) {
      problem(field)
      break
    }
    let bad = false
    for (const raw of names) {
      const parsed = splitName(raw)
      if (parsed === undefined || parsed.marketplace !== undefined) {
        bad = true
        continue
      }
      links.push({ kind, name: parsed.name, via })
    }
    if (bad) problem(field)
    break
  }
  return dedupe(links)
}

function dedupe(links: readonly DeclaredLink[]): DeclaredLink[] {
  const seen = new Set<string>()
  return links.filter((link) => {
    const key = `${link.kind}\0${link.name}\0${link.marketplace ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
