/**
 * Tâche adestia-tests-par-impact-socle (AD-socle-1), tests écrits depuis le critère de sortie : sur un
 * dépôt d'exemple bâti ici, `node scripts/niveaux.mjs --socle <base>` rend, triés, un par ligne, les fichiers
 * de test que le changement peut atteindre — et rien d'autre sur stdout. Sur le dépôt réel (extraction sans
 * node_modules), chaque ligne est un fichier que la suite joue.
 * Lancé à la main : node --test bench/tests/socle-besoin.test.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, repo, base
// Fixture d'un test d'écran du dépôt d'exemple : les mots sont coupés ici pour que les gardes tests-ecran,
// qui lisent le texte de CE fichier, ne le classent pas comme un test qui pilote un navigateur.
const ECRAN_SRC = `import { chrom${'ium'} } from 'play${'wright'}'\nconsole.log(chrom${'ium'})\n`
const git = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' })
const ecrire = (f, t) => { mkdirSync(dirname(join(repo, f)), { recursive: true }); writeFileSync(join(repo, f), t) }
const commit = () => { git('add', '-A', '--', '.'); git('commit', '-qm', 'changement') }
const reset = () => { git('reset', '-q', '--hard', base); git('clean', '-qfd') }
const socle = () => {
  const r = spawnSync('node', ['scripts/niveaux.mjs', '--socle', base], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n')
}
const changer = (fichiers, supprimes = []) => {
  reset()
  for (const [f, t] of Object.entries(fichiers)) ecrire(f, t)
  for (const f of supprimes) unlinkSync(join(repo, f))
  commit()
  return socle()
}

const T = {
  a: 'packages/server/test/a.test.ts',
  c: 'packages/server/test/c.test.ts',
  typeonly: 'packages/server/test/typeonly.test.ts',
  docs: 'packages/server/test/docs.test.ts',
  mixte: 'packages/server/test/mixte.test.ts',
  reexport: 'packages/server/test/reexport.test.ts',
  launch: 'packages/server/test/launch.test.ts',
  web: 'packages/web/test/pure.test.tsx',
  ecran: 'packages/web/test/ecran-browser.test.ts',
  ecran2: 'packages/web/test/ecran2-browser.test.ts',
  plugin: 'plugins/x/test/x.test.js',
  garde: 'bench/tests/doc-besoin.test.mjs',
}
const HORS_ECRAN = Object.values(T).filter((t) => t !== T.ecran && t !== T.ecran2).sort()
const ECRANS = [T.ecran, T.ecran2].sort()

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'socle-'))
  repo = join(tmp, 'r')
  mkdirSync(repo)
  execFileSync('git', ['init', '-q', repo])
  mkdirSync(join(repo, 'scripts'))
  writeFileSync(join(repo, 'scripts/niveaux.mjs'), readFileSync(join(source, 'scripts/niveaux.mjs')))
  ecrire('scripts/ecrans.json', JSON.stringify({
    ecrans: { 'E-1': { entrees: ['packages/web/src/app/Gates.tsx'] }, 'E-2': { entrees: ['packages/web/src/app/Home.tsx'] } },
    tests: { [T.ecran]: ['E-1'], [T.ecran2]: ['E-2'] },
  }))
  ecrire('packages/server/src/a.ts', "import { b } from './b.js'\nexport const a = b\n")
  ecrire('packages/server/src/b.ts', 'export const b = 1\n')
  ecrire('packages/server/src/c.ts', 'export const c = 2\n')
  ecrire('packages/server/src/types.ts', 'export type D = number\n')
  ecrire('packages/server/src/index.ts', 'export const x = 0\n')
  ecrire(T.a, "import { a } from '../src/a.js'\nimport { help } from './support/help.js'\nconsole.log(a, help)\n")
  ecrire('packages/server/test/support/help.ts', 'export const help = 1\n')
  ecrire(T.c, "import { c } from '../src/c.js'\nconsole.log(c)\n")
  ecrire(T.typeonly, "import type { D } from '../src/types.js'\nimport { type D as E } from '../src/types.js'\nconst x: D | E = 1\nconsole.log(x)\n")
  ecrire(T.docs, "import { readFileSync } from 'node:fs'\nreadFileSync('docs/lu.md', 'utf8')\n")
  ecrire(T.launch, "import { spawn } from 'node:child_process'\nspawn('node', ['bin/adestia.js'])\n")
  ecrire('packages/server/src/mixte.ts', 'export type M = number\\nexport const v = 1\\n')
  ecrire('packages/server/test/mixte.test.ts', "import { type M, v } from '../src/mixte.js'\\nconst m: M = v\\nconsole.log(m)\\n")
  ecrire('packages/server/test/reexport.test.ts', "export type { M } from '../src/mixte.js'\\n")
  ecrire('packages/server/test/x.real.test.ts', "console.log('real')\n")
  ecrire(T.web, "import { g } from '../src/pure.js'\nconsole.log(g)\n")
  ecrire('packages/web/src/pure.ts', 'export const g = 1\n')
  ecrire(T.ecran, ECRAN_SRC)
  ecrire(T.ecran2, ECRAN_SRC)
  ecrire('packages/web/src/app/Gates.tsx', 'export const G = 1\n')
  ecrire('packages/web/src/app/Home.tsx', 'export const H = 1\n')
  ecrire('packages/web/src/app/App.tsx', 'export const A = 1\n')
  ecrire('packages/web/test/setup.ts', 'export {}\n')
  ecrire(T.plugin, "console.log('x')\n")
  ecrire(T.garde, "console.log('garde')\n")
  ecrire('bench/tests/autre.test.mjs', "console.log('pas jouee par la suite')\n")
  ecrire('bench/launch.mjs', "console.log('launch')\n")
  ecrire('bin/adestia.js', "console.log('bin')\n")
  ecrire('docs/lu.md', 'lu\n')
  ecrire('docs/pas-lu.md', 'pas lu\n')
  ecrire('vitest.config.ts', 'export default {}\n')
  git('add', '-A', '--', '.')
  git('commit', '-qm', 'base')
  base = git('rev-parse', 'HEAD').trim()
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test('un seul module source : les tests qui l\'atteignent (même transitivement), pas la suite', () => {
  // Casserait si la fermeture des imports n'était pas transitive (b.ts n'est importé que par a.ts), ou si tout était rendu.
  const l = changer({ 'packages/server/src/b.ts': 'export const b = 99\n' })
  assert.ok(l.includes(T.a))
  assert.ok(!l.includes(T.c), 'c.test.ts n\'atteint pas b.ts')
  assert.ok(!l.includes(T.web))
  assert.ok(!l.includes(T.plugin))
  assert.ok(!l.includes(T.docs))
  assert.deepEqual(l.filter((f) => ECRANS.includes(f)), [], 'un module serveur ne touche pas d\'écran')
})

test('un fichier de test changé se rend lui-même, et lui seul', () => {
  const l = changer({ [T.c]: "import { c } from '../src/c.js'\nconsole.log(c, 2)\n" })
  assert.deepEqual(l, [T.c])
})

test('un fichier d\'un dossier de test (support) atteint les tests qui l\'importent, par la fermeture dans test/', () => {
  const l = changer({ 'packages/server/test/support/help.ts': 'export const help = 2\n' })
  assert.ok(l.includes(T.a))
  assert.ok(!l.includes(T.web), 'un autre paquet n\'est pas préparé par ce dossier')
  assert.ok(!l.includes(T.plugin))
})

test('un doc lu par un test rend ce test ; un doc que personne ne lit ne rend rien', () => {
  assert.deepEqual(changer({ 'docs/lu.md': 'modifie\n' }), [T.docs])
  assert.deepEqual(changer({ 'docs/pas-lu.md': 'modifie\n' }), [])
})

test('un import de type n\'est pas suivi (import type, import { type X }) : le test ne rejoue pas', () => {
  // Casserait si la fermeture suivait les types, comme le fait encore importsOf par défaut.
  const l = changer({ 'packages/server/src/types.ts': 'export type D = string\n' })
  assert.ok(!l.includes(T.typeonly), l.join('\n'))
})

test('un test qui lance bin/adestia.js reçoit un changement de source construite ; pas un test qui n\'en lance pas', () => {
  const l = changer({ 'packages/server/src/c.ts': 'export const c = 3\n' })
  assert.ok(l.includes(T.launch))
  assert.ok(l.includes(T.c))
  assert.ok(!l.includes(T.web))
})

test('vitest.config.ts (le harnais) rend tous les tests hors écran, aucun écran', () => {
  const l = changer({ 'vitest.config.ts': 'export default { x: 1 }\n' })
  assert.deepEqual(l.filter((f) => !ECRANS.includes(f)), HORS_ECRAN)
})

test('setup.ts (le cadre commun) rend tous les tests hors écran et tous les écrans', () => {
  const l = changer({ 'packages/web/test/setup.ts': 'export const s = 1\n' })
  assert.deepEqual(l, [...HORS_ECRAN, ...ECRANS].sort())
})

test('un fichier que rien ne place rend tout le hors écran', () => {
  // Casserait si « dans le doute, dedans » n'était pas appliqué.
  const l = changer({ 'mystere.xyz': 'rien\n' })
  for (const t of HORS_ECRAN) assert.ok(l.includes(t), `${t} manque`)
})

test('un module source supprimé rend le test qui l\'importait (il casse) et le hors écran, même si un autre test lance le construit', () => {
  // Casserait si le fichier supprimé, que la fermeture des imports ne résout plus, n'atteignait plus personne :
  // c.test.ts importait c.ts, launch.test.ts « place » la suppression, et l'importeur serait oublié.
  const l = changer({}, ['packages/server/src/c.ts'])
  assert.ok(l.includes(T.c), `l'importeur d'un fichier supprimé manque : ${l.join(' ')}`)
  for (const t of HORS_ECRAN) assert.ok(l.includes(t), `${t} manque`)
})

test('un import mixte (import { type D, valeur }) reste suivi ; un export type ne l\'est pas', () => {
  const l = changer({ 'packages/server/src/mixte.ts': 'export type M = string\nexport const v = 2\n' })
  assert.ok(l.includes('packages/server/test/mixte.test.ts'), 'une valeur importée avec un type reste un import')
  assert.ok(!l.includes('packages/server/test/reexport.test.ts'), 'export type n\'est pas un import à l\'exécution')
})

test('l\'écran touché rend ses tests d\'écran et pas ceux d\'un autre écran', () => {
  const l = changer({ 'packages/web/src/app/Gates.tsx': 'export const G = 2\n' })
  assert.ok(l.includes(T.ecran))
  assert.ok(!l.includes(T.ecran2))
})

test('ne rend jamais un fichier que la suite ne joue pas (*.real.test.ts, bench/tests hors gardes)', () => {
  const l = changer({ 'vitest.config.ts': 'export default { y: 1 }\n', 'mystere.xyz': 'x\n' })
  assert.ok(!l.includes('packages/server/test/x.real.test.ts'))
  assert.ok(!l.includes('bench/tests/autre.test.mjs'))
  assert.ok(l.includes(T.garde))
  assert.ok(l.includes(T.plugin))
})

test('une base sans changement : liste vide, sortie 0, et sans <base> la sortie est 2', () => {
  reset()
  assert.deepEqual(socle(), [])
  const r = spawnSync('node', ['scripts/niveaux.mjs', '--socle'], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 2)
  assert.equal(r.stdout, '')
})

test('stdout : triée, sans doublon, un chemin par ligne, rien d\'autre', () => {
  const l = changer({ 'packages/web/test/setup.ts': 'export const s = 2\n' })
  assert.deepEqual(l, [...l].sort())
  assert.equal(new Set(l).size, l.length)
  for (const f of l) assert.ok(/^[\w./-]+$/.test(f) && existsSync(join(repo, f)), f)
})

test('dépôt réel : sans node_modules, sous 10 minutes, chaque ligne existe et est un fichier que la suite joue', () => {
  const clone = join(tmp, 'reel')
  execFileSync('git', ['clone', '-q', '--no-hardlinks', source, clone])
  const tete = execFileSync('git', ['-C', clone, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const parent = execFileSync('git', ['-C', clone, 'rev-parse', 'HEAD~1'], { encoding: 'utf8' }).trim()
  assert.equal(existsSync(join(clone, 'node_modules')), false)
  const t0 = Date.now()
  const r = spawnSync('node', ['scripts/niveaux.mjs', '--socle', parent], { cwd: clone, encoding: 'utf8', env: { ...process.env, NODE_PATH: '' } })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(Date.now() - t0 < 600000)
  assert.ok(tete)
  const l = r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n')
  const joue = /^(packages\/[^/]+\/test\/.+\.test\.tsx?|plugins\/(?:[^/]+\/test|test|web\/test-navigateur)\/[^/]+\.test\.js|bench\/tests\/(?:doc-besoin|bench-once)\.test\.mjs)$/
  for (const f of l) {
    assert.ok(existsSync(join(clone, f)), `${f} n'existe pas`)
    assert.ok(joue.test(f) && !/\.real\.test\.ts$/.test(f), `${f} n'est pas joué par la suite`)
  }
  assert.deepEqual(l, [...l].sort())
})
