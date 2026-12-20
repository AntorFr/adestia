/**
 * The documentation regime, checked on the repository's files from the feature's Livre and exit
 * criterion (adestia-docs-regime): one page per subsystem under docs/systemes/, ceilings in
 * bytes, decisions as ADR files, ARCHITECTURE.md reduced, every B-/P-/E-/AD- identifier of
 * main kept, no code of the product changed. No server: the product here is the text.
 *
 *   node --test bench/tests/regime-docs-ensemble.test.mjs
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
const hasMain = (() => { try { git('rev-parse', '--verify', '-q', 'main'); return true } catch { return false } })()
const tracked = git('ls-files').split('\n').filter((f) => f && existsSync(join(root, f)))
const docsMd = tracked.filter((f) => /^docs\/.*\.md$/.test(f))
const yaml = readFileSync(join(root, '.sdlc.yaml'), 'utf8')

const SUBSYSTEMS = ['socle', 'chat', 'pages', 'plugins', 'instance', 'outillage']

describe('B-regime — one page per subsystem, declared', () => {
  for (const s of SUBSYSTEMS) {
    test(`${s} is declared in .sdlc.yaml and its page exists`, () => {
      assert.match(yaml, new RegExp(`^\\s+${s}: \\{doc: docs/systemes/${s}\\.md\\}`, 'm'))
      assert.ok(existsSync(join(root, `docs/systemes/${s}.md`)))
    })
  }
  test('the whole product lives in socle.md, whose size is under 50000 bytes', () => {
    assert.ok(statSync(join(root, 'docs/systemes/socle.md')).size < 50000 + 1)
  })
  test('no page of docs/systemes/ is unknown to the declaration (no orphan)', () => {
    const pages = docsMd.filter((f) => f.startsWith('docs/systemes/'))
    const missing = pages.filter((f) => !yaml.includes(f))
    assert.deepEqual(missing, [])
  })
  test('nothing .md sits under docs/ outside adr, maquettes, guides, systemes and the charter', () => {
    const bad = docsMd.filter((f) => !/^docs\/(adr|maquettes|guides|systemes)\//.test(f) && !/^docs\/charte/.test(f))
    assert.deepEqual(bad, [])
  })
})

describe('B-regime — ceilings', () => {
  test('every page under docs/systemes/ holds its declared ceiling, and the pages of the six subsystems 50000 bytes', () => {
    const over = []
    for (const f of docsMd.filter((x) => x.startsWith('docs/systemes/'))) {
      const m = yaml.match(new RegExp(`^\\s+${f.replace(/[.]/g, '\\.')}: (\\d+)\\s*$`, 'm'))
      if (!m) { over.push(`${f}: no ceiling`); continue }
      const size = statSync(join(root, f)).size
      if (size > Number(m[1])) over.push(`${f}: ${size} > ${m[1]}`)
      if (!f.includes('/tests-ecran/') && size > 50000) over.push(`${f}: ${size} > 50000`)
    }
    assert.deepEqual(over, [])
  })
  test('ARCHITECTURE.md is under 40000 bytes', () => {
    assert.ok(statSync(join(root, 'ARCHITECTURE.md')).size <= 40000)
  })
})

describe('B-regime — decisions are ADR files', () => {
  const adrs = tracked.filter((f) => /^docs\/adr\/.+\.md$/.test(f))
  test('the ADR of the regime itself exists', () => {
    assert.ok(existsSync(join(root, 'docs/adr/0001-docs-by-subsystem.md')))
  })
  test('every ADR file is numbered NNNN-… with a unique number under 0600', () => {
    const nums = adrs.map((f) => f.split('/').pop().slice(0, 4))
    assert.ok(nums.every((n) => /^0[0-5]\d\d$/.test(n)), nums.filter((n) => !/^0[0-5]\d\d$/.test(n)).join())
    assert.equal(new Set(nums).size, nums.length)
  })
  test('every ADR carries a status in its front matter', () => {
    const bad = adrs.filter((f) => !/^---\nstatus: (accepted|retired|superseded\S*|proposed)/.test(readFileSync(join(root, f), 'utf8')))
    assert.deepEqual(bad, [])
  })
  test('every ADR file is indexed by name in a page of docs/systemes/', () => {
    const pages = docsMd.filter((f) => f.startsWith('docs/systemes/')).map((f) => readFileSync(join(root, f), 'utf8')).join('\n')
    const bad = adrs.filter((f) => !pages.includes(f.split('/').pop().replace(/\.md$/, '')) && !pages.includes(f))
    assert.deepEqual(bad, [])
  })
})

describe('B-regime — the present tense, no history', () => {
  test('the retired sources are gone', () => {
    for (const f of ['DESIGN.md', 'docs/parcours.md', 'docs/ecrans.md', 'docs/donnees.md']) assert.equal(existsSync(join(root, f)), false, f)
  })
  test('no heading of history or target state remains in ARCHITECTURE.md or docs/', () => {
    const files = ['ARCHITECTURE.md', ...docsMd]
    const bad = []
    for (const f of files) {
      for (const l of readFileSync(join(root, f), 'utf8').split('\n')) if (/^#+ .*(Decisions of|Target states?|Decision log|Historique|Journal)\b/i.test(l)) bad.push(`${f}: ${l}`)
    }
    assert.deepEqual(bad, [])
  })
})

describe('B-regime — identifiers of main are all kept', { skip: !hasMain && 'no main ref' }, () => {
  const ID = /\b(?:B|P|E|AD)-(?:[a-z0-9]+-)*\d+\b/g
  const mdOf = (ref) => git('ls-tree', '-r', '--name-only', ref).split('\n').filter((f) => f.endsWith('.md') && (f === 'ARCHITECTURE.md' || f === 'DESIGN.md' || f.startsWith('docs/')))
  const idsIn = (texts) => new Set(texts.flatMap((t) => t.match(ID) ?? []))
  test('every B-/P-/E-/AD- identifier found in the docs of main is still found in the docs now', () => {
    const before = idsIn(mdOf('main').map((f) => git('show', `main:${f}`)))
    const after = idsIn(['ARCHITECTURE.md', ...docsMd].map((f) => readFileSync(join(root, f), 'utf8')))
    assert.ok(before.size > 100, `sanity: ${before.size} identifiers in main`)
    assert.deepEqual([...before].filter((i) => !after.has(i)).sort(), [])
  })
})

describe('B-regime — no code of the product changes', { skip: !hasMain && 'no main ref' }, () => {
  test('no source file of packages/*/src, plugins/*/ (non-test) or skills/ differs from main', () => {
    const changed = git('diff', '--name-only', 'main...HEAD', '--', 'packages', 'plugins', 'skills').split('\n').filter(Boolean)
    const code = changed.filter((f) => !/\.md$/.test(f) && !/(^|\/)test\//.test(f) && !/\.test\.[cm]?[jt]sx?$/.test(f))
    assert.deepEqual(code, [])
  })
})
