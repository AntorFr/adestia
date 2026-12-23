/**
 * What an update changes, as text (AD-maj-6): the unified difference of two
 * landings, computed on demand and never stored.
 */

const CONTEXT = 3
const MAX_LINES = 2000
/** Cells of the line-by-line table above which the middle is shown as one replaced block. */
const MAX_CELLS = 4_000_000

/** One file of a landing: where it lands and its bytes. */
export interface LandedFile {
  readonly path: string
  readonly bytes: Buffer
  readonly member?: { readonly kind: string; readonly name: string }
}

/** The difference of one file between two landings; `diff` only for text that changed. */
export interface FileChange {
  readonly path: string
  readonly change: 'added' | 'changed' | 'removed'
  readonly member?: { readonly kind: string; readonly name: string }
  readonly binary?: true
  readonly diff?: string
}

const isBinary = (bytes: Buffer): boolean => bytes.includes(0) || !isUtf8(bytes)

function isUtf8(bytes: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

const linesOf = (text: string): string[] => {
  if (text === '') return []
  const lines = text.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

type Op = { readonly kind: ' ' | '-' | '+'; readonly text: string }

/** The edit script between two line lists: common ends trimmed, the middle by longest common subsequence. */
function script(before: readonly string[], after: readonly string[]): Op[] {
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head += 1
  let tail = 0
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1
  }
  const a = before.slice(head, before.length - tail)
  const b = after.slice(head, after.length - tail)
  const ops: Op[] = before.slice(0, head).map((text) => ({ kind: ' ', text }))

  if (a.length * b.length > MAX_CELLS) {
    for (const text of a) ops.push({ kind: '-', text })
    for (const text of b) ops.push({ kind: '+', text })
  } else {
    const width = b.length + 1
    const table = new Uint32Array((a.length + 1) * width)
    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        table[i * width + j] =
          a[i] === b[j]
            ? (table[(i + 1) * width + j + 1] as number) + 1
            : Math.max(table[(i + 1) * width + j] as number, table[i * width + j + 1] as number)
      }
    }
    let i = 0
    let j = 0
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        ops.push({ kind: ' ', text: a[i] as string })
        i += 1
        j += 1
      } else if ((table[(i + 1) * width + j] as number) >= (table[i * width + j + 1] as number)) {
        ops.push({ kind: '-', text: a[i] as string })
        i += 1
      } else {
        ops.push({ kind: '+', text: b[j] as string })
        j += 1
      }
    }
    for (; i < a.length; i += 1) ops.push({ kind: '-', text: a[i] as string })
    for (; j < b.length; j += 1) ops.push({ kind: '+', text: b[j] as string })
  }
  for (const text of before.slice(before.length - tail)) ops.push({ kind: ' ', text })
  return ops
}

/** A unified difference, 3 lines of context, cut at 2 000 lines with « … et N lignes de plus ». */
export function unifiedDiff(path: string, before: string, after: string): string {
  const ops = script(linesOf(before), linesOf(after))
  const out: string[] = [`--- a/${path}`, `+++ b/${path}`]

  // The hunks: runs of changes, joined while their context overlaps.
  const changed = ops.flatMap((op, index) => (op.kind === ' ' ? [] : [index]))
  const ranges: [number, number][] = []
  for (const index of changed) {
    const from = Math.max(0, index - CONTEXT)
    const to = Math.min(ops.length, index + CONTEXT + 1)
    const last = ranges[ranges.length - 1]
    if (last && from <= last[1]) last[1] = to
    else ranges.push([from, to])
  }
  for (const [from, to] of ranges) {
    let oldStart = 1
    let newStart = 1
    for (const op of ops.slice(0, from)) {
      if (op.kind !== '+') oldStart += 1
      if (op.kind !== '-') newStart += 1
    }
    const slice = ops.slice(from, to)
    const oldCount = slice.filter((op) => op.kind !== '+').length
    const newCount = slice.filter((op) => op.kind !== '-').length
    out.push(`@@ -${oldCount === 0 ? oldStart - 1 : oldStart},${oldCount} +${newCount === 0 ? newStart - 1 : newStart},${newCount} @@`)
    for (const op of slice) out.push(`${op.kind}${op.text}`)
  }
  if (out.length <= MAX_LINES) return out.join('\n')
  return [...out.slice(0, MAX_LINES), `… et ${out.length - MAX_LINES} lignes de plus`].join('\n')
}

/** What differs between two landings: an added, removed or changed file; text with its difference, a binary one flagged. */
export function changesBetween(before: ReadonlyMap<string, Buffer>, after: readonly LandedFile[]): FileChange[] {
  const changes: FileChange[] = []
  const seen = new Set<string>()
  for (const file of after) {
    seen.add(file.path)
    const old = before.get(file.path)
    const member = file.member !== undefined ? { member: file.member } : {}
    if (old === undefined) {
      changes.push({ path: file.path, change: 'added', ...member, ...(isBinary(file.bytes) ? { binary: true as const } : {}) })
      continue
    }
    if (old.equals(file.bytes)) continue
    changes.push(
      isBinary(old) || isBinary(file.bytes)
        ? { path: file.path, change: 'changed', ...member, binary: true }
        : { path: file.path, change: 'changed', ...member, diff: unifiedDiff(file.path, old.toString('utf8'), file.bytes.toString('utf8')) },
    )
  }
  for (const path of before.keys()) if (!seen.has(path)) changes.push({ path, change: 'removed' })
  return changes.sort((a, b) => a.path.localeCompare(b.path))
}
