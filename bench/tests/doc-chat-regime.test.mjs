/**
 * The chat page of the docs regime holds what its plan lists: every identifier of the chat list
 * is found (git grep -w) in docs/systemes/chat.md, docs/systemes/chat/ or an ADR 0100-0199; every
 * ADR of the range has its index line in chat.md; no created file passes its ceiling; no epic or
 * feature name is a chapter.
 *
 *   node --test bench/tests/doc-chat-regime.test.mjs
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(resolve(root, p), 'utf8')
const IDS = ['P-2', 'P-3', 'P-16', 'B-14', 'B-22', 'B-paste-1', 'B-copie-1', 'E-16', 'E-17', 'E-18',
  'AD-12', 'AD-19', 'AD-23', 'AD-28', 'AD-copie-1', 'AD-outils-1']
const adrs = readdirSync(resolve(root, 'docs/adr')).filter((f) => /^01\d\d-.*\.md$/.test(f))
const subpages = readdirSync(resolve(root, 'docs/systemes/chat')).map((f) => `docs/systemes/chat/${f}`)
const created = ['docs/systemes/chat.md', ...subpages, ...adrs.map((f) => `docs/adr/${f}`)]
const chapters = (p) => read(p).split('\n').filter((l) => /^#{1,6} /.test(l))

for (const id of IDS) {
  test(`${id} is found with grep -w in the chat page, its subpages or an ADR 0100-0199`, () => {
    const out = execFileSync('git', ['grep', '-w', '-l', '-e', id, '--', 'docs/systemes/chat.md',
      'docs/systemes/chat/', ...adrs.map((f) => `docs/adr/${f}`)], { cwd: root, encoding: 'utf8' })
    assert.ok(out.trim().length > 0, `${id} not found`)
  })
}

test('the chat range holds ADRs, each with its index line in chat.md', () => {
  assert.ok(adrs.length >= 1)
  const chat = read('docs/systemes/chat.md')
  for (const f of adrs) {
    assert.ok(chat.split('\n').some((l) => l.startsWith('|') && l.includes(`docs/adr/${f}`)),
      `${f} has no index row in chat.md`)
  }
})

test('every ADR number of the range is unique and its file names an AD of the chat list', () => {
  const nums = adrs.map((f) => f.slice(0, 4))
  assert.equal(new Set(nums).size, nums.length)
  for (const f of adrs) assert.ok(IDS.some((id) => f.includes(id)), `${f} matches no chat AD`)
})

test('no created file passes its ceiling (declared in .sdlc.yaml)', () => {
  const yaml = read('.sdlc.yaml')
  for (const p of created) {
    const m = yaml.match(new RegExp(`^\\s+${p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}: (\\d+)`, 'm'))
    const ceiling = m ? Number(m[1]) : 50000
    assert.ok(statSync(resolve(root, p)).size <= ceiling, `${p} passes ${ceiling} bytes`)
  }
  assert.ok(existsSync(resolve(root, 'docs/systemes/chat/moteurs.md')))
})

test('no epic or feature name is a chapter', () => {
  for (const p of created) {
    for (const h of chapters(p)) {
      assert.doesNotMatch(h, /\b(adestia-[a-z-]+|epic|feature)\b/i, `${p}: ${h}`)
    }
  }
})
