/**
 * tests.fichiers, from the need only: the command declared in .sdlc.yaml, run in a fresh worktree of HEAD
 * without node_modules, brings a test name back to its file. Hard-coded expectations.
 *   node --test bench/tests/tests-fichiers-ensemble.test.mjs   (not played by the suite, like the other *-besoin)
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, tree, commande
const jouer = (...noms) => {
  const sh = commande.replace('{tests}', noms.map((n) => `'${n}'`).join(' '))
  const r = spawnSync('sh', ['-c', sh], { cwd: tree, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout
}
before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'tf-ensemble-'))
  tree = join(tmp, 'tree')
  execFileSync('git', ['worktree', 'add', '--detach', tree, 'HEAD'], { cwd: source })
  assert.ok(!existsSync(join(tree, 'node_modules')))
  commande = /^ {2}fichiers: (.+)$/m.exec(readFileSync(join(tree, '.sdlc.yaml'), 'utf8'))?.[1]
  assert.ok(commande, 'tests.fichiers is declared')
})
after(() => {
  try { execFileSync('git', ['worktree', 'remove', '--force', tree], { cwd: source }) } catch { /* gone */ }
  rmSync(tmp, { recursive: true, force: true })
})

test('declaration: {tests} placeholder, script listed in outillage, key described in README and CLAUDE.md', () => {
  assert.match(commande, /\{tests\}/)
  assert.match(readFileSync(join(tree, '.sdlc.yaml'), 'utf8'), /outillage:.*scripts\/tests-fichiers\.mjs/)
  assert.match(readFileSync(join(tree, 'README.md'), 'utf8'), /tests-fichiers\.mjs/)
  assert.match(readFileSync(join(tree, 'CLAUDE.md'), 'utf8'), /tests-fichiers\.mjs/)
})

test('a vitest name of packages/server/test gives exactly name<TAB>file', () => {
  const nom = 'packages/content/test/columns.test.ts > columns > splits in two'
  assert.equal(jouer(nom), `${nom}\tpackages/content/test/columns.test.ts\n`)
})

test('a node --test title of a bench guard gives exactly name<TAB>file', () => {
  const nom = 'test > loadPlaywright has one definition in bench/'
  assert.equal(jouer(nom), `${nom}\tbench/tests/bench-once.test.mjs\n`)
})

test('a node --test title of plugins/ gives exactly name<TAB>file', () => {
  const nom = 'test > every allow-list entry is still used by its file'
  assert.equal(jouer(nom), `${nom}\tplugins/test/emoji.test.js\n`)
})

test('a step gives nothing, exit 0', () => {
  assert.equal(jouer('etape > vitest'), '')
})

test('a title no test file holds gives nothing, exit 0', () => {
  assert.equal(jouer('test > this title exists in no file of the suite'), '')
})

test('a fragment of a real title gives nothing (no substring match)', () => {
  assert.equal(jouer('test > loadPlaywright has one'), '')
})

test('a vitest-shaped name of a file that does not exist gives nothing', () => {
  assert.equal(jouer('packages/server/test/zzz-absent.test.ts > a'), '')
})

test('two names give their own lines, one per name', () => {
  const a = 'test > loadPlaywright has one definition in bench/'
  const b = 'etape > build'
  const c = 'test > every allow-list entry is still used by its file'
  assert.equal(jouer(a, b, c), `${a}\tbench/tests/bench-once.test.mjs\n${c}\tplugins/test/emoji.test.js\n`)
})
