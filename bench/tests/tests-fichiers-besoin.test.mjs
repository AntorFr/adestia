/**
 * tests.fichiers (AD-fichiers-1 to 3): the command read in .sdlc.yaml, run in a fresh `git worktree` of HEAD
 * without node_modules, brings a test name back to its file. Not played by the suite, like the other *-besoin:
 *   node --test bench/tests/tests-fichiers-besoin.test.mjs
 * HEAD is what is checked: commit the script and .sdlc.yaml first.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, tree, commande
const git = (...a) => execFileSync('git', a, { cwd: source, encoding: 'utf8' })
const jouer = (...noms) => {
  const r = spawnSync('sh', ['-c', commande.replace('{tests}', noms.map((n) => `'${n}'`).join(' '))], { cwd: tree, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n')
}
let joues
before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'tests-fichiers-'))
  tree = join(tmp, 'tree')
  git('worktree', 'add', '--detach', tree, 'HEAD')
  assert.ok(!existsSync(join(tree, 'node_modules')), 'the extraction has no node_modules')
  const yaml = readFileSync(join(tree, '.sdlc.yaml'), 'utf8')
  commande = /^ {2}fichiers: (.+)$/m.exec(yaml)?.[1]
  assert.ok(commande, '.sdlc.yaml declares tests.fichiers')
  joues = (await import(join(tree, 'scripts/niveaux.mjs'))).fichiersJoues()
})
after(() => {
  try { git('worktree', 'remove', '--force', tree) } catch { /* already gone */ }
  rmSync(tmp, { recursive: true, force: true })
})

const premier = (dir, re) => readdirSync(join(source, dir)).find((f) => re.test(f))
const titre = (rel, re) => re.exec(readFileSync(join(source, rel), 'utf8'))[1]

test('the key takes {tests} and the script is in outillage', () => {
  assert.match(commande, /\{tests\}/)
  const yaml = readFileSync(join(tree, '.sdlc.yaml'), 'utf8')
  assert.match(yaml, /outillage:.*scripts\/tests-fichiers\.mjs/)
  assert.match(readFileSync(join(tree, 'README.md'), 'utf8'), /scripts\/tests-fichiers\.mjs/)
})

test('a vitest name gives its file; every line is a played file', () => {
  const f = `packages/server/test/${premier('packages/server/test', /\.test\.ts$/)}`
  const nom = `${f} > B1 > something`
  assert.deepEqual(jouer(nom), [`${nom}\t${f}`])
  assert.ok(joues.includes(f))
})

for (const f of ['bench/tests/doc-besoin.test.mjs', 'bench/tests/bench-once.test.mjs', 'plugins/test/emoji.test.js']) {
  test(`a node --test title of ${f} gives that file`, () => {
    const t = titre(f, /\btest\('([^'\n]+)'/)
    const nom = `test > ${t}`
    assert.ok(joues.includes(f))
    assert.ok(jouer(nom).includes(`${nom}\t${f}`))
    assert.ok(jouer(nom).every((l) => joues.includes(l.split('\t')[1])))
  })
}

test('a step gives nothing, a classname path that is not played gives nothing, zero arguments give nothing', () => {
  assert.deepEqual(jouer('etape > vitest'), [])
  assert.deepEqual(jouer('packages/server/test/nope.test.ts > x'), [])
  assert.deepEqual(jouer(), [])
})

test('a template title comes down to its file; a title held by two files gives two lines', () => {
  const nom = 'test > parcours: a Retry answered by a failure gives the message and Retry back, one fetch per press'
  assert.deepEqual(jouer(nom).map((l) => l.split('\t')[1]),
    ['plugins/atelier/test/retry-hors-ecran.test.js', 'plugins/parcours/test/retry-hors-ecran.test.js'])
})

test('no substring match: a fragment of a title gives nothing', () => {
  assert.deepEqual(jouer('test > it is under 15'), [])
})
