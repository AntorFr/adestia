/**
 * The retirement of the doc sources (adestia-docs-regime-retrait), checked from its exit criterion:
 * what remains under docs/, the ceilings, the indexes, the identifiers kept, the retired names.
 *
 *   node --test bench/tests/retrait-docs-besoin.test.mjs
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const git = (...a) => {
  try { return execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }) } catch (e) { return e.status === 1 ? '' : (() => { throw e })() }
}
const files = git('ls-files').split('\n').filter((f) => f && existsSync(join(root, f)))
const md = files.filter((f) => f.endsWith('.md'))
const ceilings = readFileSync(join(root, '.sdlc.yaml'), 'utf8')
  .split('\n').filter((l) => /^\s+\S+\.md: \d+\s*$/.test(l))
  .map((l) => l.trim().split(': ')).map(([p, n]) => [p, Number(n)])

describe('retired doc sources', () => {
  test('no .md under docs/ outside adr, maquettes, guides, systemes, charte*', () => {
    const bad = md.filter((f) => f.startsWith('docs/') && !/^docs\/(adr|maquettes|guides|systemes)\//.test(f) && !/^docs\/charte/.test(f))
    assert.deepEqual(bad, [])
  })
  test('the four retired files are gone', () => {
    for (const f of ['DESIGN', ...['parcours', 'ecrans', 'donnees'].map((n) => `docs/${n}`)].map((n) => `${n}.md`)) assert.equal(existsSync(join(root, f)), false, f)
  })
  test('no live reference to a retired source outside status, changelog and shipped code', () => {
    const out = git('grep', '-n', '-E', 'DESIGN\\.md|docs/(parcours|ecrans|donnees|tests-ecran)\\.?', '--', ':!CHANGELOG.md', ':!packages/*/src/**', ':!plugins/**', ':!skills/**', ':!.agent/status.md')
    assert.equal(out.split('\n').filter((l) => l && !l.startsWith('bench/tests/retrait-docs-besoin')).join('\n'), '')
    assert.equal(git('grep', '-n', '-E', 'DESIGN\\.md|docs/(parcours|ecrans|donnees|tests-ecran)\\.?', '--', 'plugins/*/test'), '')
  })
  test('no history heading left in ARCHITECTURE.md or docs/', () => {
    assert.equal(git('grep', '-n', '-E', '^#+ .*(Decisions of|Target states|What .adestia-|as built|Decision log)', '--', 'ARCHITECTURE.md', 'docs/'), '')
  })
})

describe('ceilings and indexes', () => {
  test('every ceiling file exists and holds its ceiling', () => {
    assert.ok(ceilings.length > 20)
    for (const [p, n] of ceilings) {
      assert.ok(existsSync(join(root, p)), `${p} missing`)
      assert.ok(statSync(join(root, p)).size <= n, `${p} over ${n}`)
    }
  })
  test('every docs/systemes page is declared', () => {
    const declared = new Set(ceilings.map(([p]) => p))
    assert.deepEqual(md.filter((f) => f.startsWith('docs/systemes/') && !declared.has(f)), [])
  })
  test('every ADR has an index line in a subsystem page, every sub-page one in its page', () => {
    const pages = md.filter((f) => f.startsWith('docs/systemes/')).map((f) => readFileSync(join(root, f), 'utf8')).join('\n') + readFileSync(join(root, 'ARCHITECTURE.md'), 'utf8')
    for (const a of md.filter((f) => /^docs\/adr\/.+\.md$/.test(f))) {
      const n = a.split('/').pop()
      if (/^(README|index)/i.test(n)) continue
      assert.ok(pages.includes(n), `${n} not indexed`)
    }
    for (const f of md.filter((f) => /^docs\/systemes\/[^/]+\/.+\.md$/.test(f))) {
      const parent = f.replace(/\/[^/]+$/, '.md')
      if (!existsSync(join(root, parent))) continue
      assert.ok(readFileSync(join(root, parent), 'utf8').includes(f.split('/').pop()), `${f} not in ${parent}`)
    }
  })
  test('ARCHITECTURE.md is reduced to its map', () => {
    assert.ok(statSync(join(root, 'ARCHITECTURE.md')).size <= 40000)
  })
})

describe('identifiers kept', () => {
  test('every B-/P-/E-/AD- identifier of origin/main is still in a .md', { skip: !git('rev-parse', '--verify', '-q', 'origin/main').trim() && 'no origin/main' }, () => {
    const ids = (ref) => new Set(git('grep', '-h', '-o', '-w', '-E', '(B|P|E|AD)-[a-z0-9-]*[0-9]+', ...(ref ? [ref] : []), '--', '*.md').split('\n').filter(Boolean))
    const before = ids('origin/main'); const now = ids()
    assert.deepEqual([...before].filter((i) => !now.has(i)), [])
  })
})
