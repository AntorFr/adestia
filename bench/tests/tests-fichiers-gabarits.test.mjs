/**
 * tests.fichiers, templates with substitutions, from the doc (ARCHITECTURE.md AD-fichiers-2 rule 3, README tests.fichiers):
 * a template with substitutions matches by its fixed parts, but counts only as a title (right after test(/it(/describe(/
 * suite(/skip(/only(/todo(/concurrent( or after the `)(` of it.each(rows)(), and needs a non-empty fixed part.
 * Fixture test file written in a fresh worktree of HEAD. Hard-coded expectations.
 *   node --test bench/tests/tests-fichiers-gabarits.test.mjs   (not played by the suite, like the other *-besoin)
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const FIXTURE = 'plugins/test/zz-gabarits-fixture.test.js'
let tmp, tree, commande
const jouer = (...noms) => {
  const sh = commande.replace('{tests}', noms.map((n) => `'${n}'`).join(' '))
  const r = spawnSync('sh', ['-c', sh], { cwd: tree, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.split('\n').filter(Boolean)
}
const lignes = (...noms) => jouer(...noms)
before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'tf-gabarits-'))
  tree = join(tmp, 'tree')
  execFileSync('git', ['worktree', 'add', '--detach', tree, 'HEAD'], { cwd: source })
  commande = /^ {2}fichiers: (.+)$/m.exec(readFileSync(join(tree, '.sdlc.yaml'), 'utf8'))?.[1]
  assert.ok(commande, 'tests.fichiers is declared')
  writeFileSync(join(tree, FIXTURE), [
    "import { test, it, describe } from 'node:test'",
    'const a = 1, b = 2, x = 3, rows = []',
    'test(`gabarit-test ${x} fin`, () => {})',
    'describe(`gabarit-describe ${a} bloc`, () => {})',
    'it.each(rows)(`gabarit-each ${a} ligne`, () => {})',
    'test.only(`gabarit-only ${a} seul`, () => {})',
    'const hors = `gabarit-variable ${a}:${b} fin`',
    'test(`${a}${b}`, () => {})',
    'test(`entier gabarit sans substitution`, () => {})',
    '',
  ].join('\n'))
})
after(() => {
  try { execFileSync('git', ['worktree', 'remove', '--force', tree], { cwd: source }) } catch { /* gone */ }
  rmSync(tmp, { recursive: true, force: true })
})

test('a template after test( matches a title built from its fixed parts, and gives its file', () => {
  assert.deepEqual(lignes('test > gabarit-test 42 fin'), [`test > gabarit-test 42 fin\t${FIXTURE}`])
})

test('a template after describe(, after it.each(rows)( and after test.only( counts as a title', () => {
  assert.deepEqual(lignes('test > gabarit-describe zz bloc'), [`test > gabarit-describe zz bloc\t${FIXTURE}`])
  assert.deepEqual(lignes('test > gabarit-each zz ligne'), [`test > gabarit-each zz ligne\t${FIXTURE}`])
  assert.deepEqual(lignes('test > gabarit-only zz seul'), [`test > gabarit-only zz seul\t${FIXTURE}`])
})

test('each substitution stands for at least one character: the fixed parts alone give nothing', () => {
  assert.deepEqual(lignes('test > gabarit-test  fin'), [])
  assert.deepEqual(lignes('test > gabarit-test fin'), [])
})

test('fixed parts must match in order and at both ends', () => {
  assert.deepEqual(lignes('test > xx gabarit-test 42 fin'), [])
  assert.deepEqual(lignes('test > gabarit-test 42 fin xx'), [])
})

test('a template that is not in title position (a variable) is ignored and holds no file', () => {
  assert.deepEqual(lignes('test > gabarit-variable 1:2 fin'), [])
})

test('a template with no fixed part is ignored: a title without space is held by no file', () => {
  assert.deepEqual(lignes('test > zzxqzz'), [])
})

test('a title-position template whose only fixed part is a space brings this file for a title with a space', () => {
  const espace = 'plugins/test/zz-gabarits-espace.test.js'
  writeFileSync(join(tree, espace), 'const a = 1, b = 2\ntest(`${a} ${b}`, () => {})\n')
  try {
    assert.ok(lignes('test > un titre introuvable ailleurs').includes(`test > un titre introuvable ailleurs\t${espace}`))
  } finally { rmSync(join(tree, espace)) }
})

test('a template without substitution is compared on its value', () => {
  assert.deepEqual(lignes('test > entier gabarit sans substitution'), [`test > entier gabarit sans substitution\t${FIXTURE}`])
})
