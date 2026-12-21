/**
 * The one mechanical change a rule undergoes when it lands (AD-regles-3): the
 * key that targets it is renamed for the engine that reads it. `paths:` is a
 * list of globs (Claude), `applyTo` a string of comma-separated globs
 * (Copilot). Every other byte of the front matter and of the body is kept.
 */

export type RuleTransform = 'paths-to-applyTo' | 'applyTo-to-paths'

const HEAD = /^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/

/** A glob list as a YAML value writes it: a flow list, one scalar, or block items. */
function globsOf(lines: readonly string[]): string[] {
  const globs = rawGlobsOf(lines)
  // Copilot's `applyTo` is one string of comma-separated globs (braces keep theirs).
  if (!/^\s*applyTo\s*:/.test(lines[0] ?? '')) return globs
  return globs.flatMap((glob) => splitOutsideBraces(glob)).filter((glob) => glob !== '')
}

function splitOutsideBraces(text: string): string[] {
  const out: string[] = []
  let current = ''
  let depth = 0
  for (const char of text) {
    if (char === '{') depth += 1
    else if (char === '}') depth = Math.max(0, depth - 1)
    if (char === ',' && depth === 0) {
      out.push(current.trim())
      current = ''
    } else current += char
  }
  out.push(current.trim())
  return out
}

function rawGlobsOf(lines: readonly string[]): string[] {
  const first = (lines[0] ?? '').replace(/^[^:]*:/, '').trim()
  const unquote = (raw: string): string => {
    const text = raw.trim()
    const quoted = /^(["'])([\s\S]*)\1$/.exec(text)
    return quoted ? (quoted[2] as string) : text
  }
  if (first.startsWith('[')) {
    const inner = first.slice(1, first.lastIndexOf(']') < 0 ? undefined : first.lastIndexOf(']'))
    return splitQuoted(inner).map(unquote).filter((glob) => glob !== '')
  }
  if (first !== '') return splitQuoted(first).map(unquote).filter((glob) => glob !== '')
  return lines
    .slice(1)
    .map((line) => /^\s*-\s*(.*)$/.exec(line)?.[1])
    .filter((item): item is string => item !== undefined)
    .map(unquote)
    .filter((glob) => glob !== '')
}

/** Splits on commas outside quotes. */
function splitQuoted(text: string): string[] {
  const out: string[] = []
  let current = ''
  let quote: string | undefined
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = undefined
      current += char
    } else if (char === '"' || char === "'") {
      quote = char
      current += char
    } else if (char === ',') {
      out.push(current)
      current = ''
    } else current += char
  }
  out.push(current)
  return out
}

const quoteDouble = (value: string): string => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/**
 * Rewrites the targeting key of a rule for the engine whose zone it lands in.
 * Answers the text untouched when the rule has no targeting or already speaks
 * the engine's key.
 */
export function retargetRule(text: string, to: 'paths' | 'applyTo'): { text: string; transform?: RuleTransform } {
  const match = HEAD.exec(text)
  if (!match) return { text }
  const head = match[1] as string
  const lines = head.split(/\r?\n/)
  const from = to === 'applyTo' ? 'paths' : 'applyTo'
  const key = new RegExp(`^${from}\\s*:`)
  if (lines.some((line) => new RegExp(`^${to}\\s*:`).test(line))) return { text }
  const start = lines.findIndex((line) => key.test(line))
  if (start < 0) return { text }
  let end = start + 1
  while (end < lines.length && /^(\s+|-\s)/.test(lines[end] as string) && (lines[end] as string).trim() !== '') end += 1
  const globs = globsOf(lines.slice(start, end))
  const written =
    to === 'applyTo' ? `applyTo: ${quoteDouble(globs.join(','))}` : `paths: [${globs.map(quoteDouble).join(', ')}]`
  // Same line ending as the head: a CRLF file stays CRLF.
  const eol = /\r\n/.test(head) ? '\r\n' : '\n'
  const rewritten = [...lines.slice(0, start), written, ...lines.slice(end)].join(eol)
  const open = (/^---\r?\n/.exec(text) as RegExpExecArray)[0].length
  return {
    text: `${text.slice(0, open)}${rewritten}${text.slice(open + head.length)}`,
    transform: to === 'applyTo' ? 'paths-to-applyTo' : 'applyTo-to-paths',
  }
}
