/**
 * Feature adestia-tests-par-impact, tests d'ensemble écrits depuis le besoin (critère de sortie de la fiche),
 * sans avoir lu le code du socle : sur une extraction de la tête, sans node_modules, les deux commandes
 * déclarées dans .sdlc.yaml (`tests.socle_liste` avec {base}, `tests.jouer` avec {fichiers}) font ce que
 * la chaîne en attend. Les attendus sont des chemins et des nombres écrits ici.
 * Lancé à la main : node --test bench/tests/socle-ensemble-verif.test.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = process.env.ADESTIA_SOURCE ?? resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, repo, base
const git = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' })
const reset = () => { git('reset', '-q', '--hard', base); git('clean', '-qfd') }
const changer = (fichier, texte = '\n// changement de test\n') => {
  appendFileSync(join(repo, fichier), texte)
  git('commit', '-qam', 'changement')
}
const commande = (cle, valeur) => {
  const ligne = readFileSync(join(repo, '.sdlc.yaml'), 'utf8').split('\n').find((l) => l.trim().startsWith(`${cle}:`))
  assert.ok(ligne, `.sdlc.yaml ne déclare pas tests.${cle}`)
  return ligne.trim().slice(cle.length + 1).replace(/#.*$/, '').trim().replace('{base}', base).replace('{fichiers}', valeur ?? '')
}
const socle = () => {
  const r = spawnSync('sh', ['-c', commande('socle_liste')], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return { lignes: r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n'), stdout: r.stdout }
}
const jouer = (lignes) => {
  const liste = join(tmp, 'liste.txt')
  writeFileSync(liste, lignes.length ? `${lignes.join('\n')}\n` : '')
  return spawnSync('sh', ['-c', commande('jouer', liste)], { cwd: repo, encoding: 'utf8', timeout: 540_000, env: { ...process.env, NODE_TEST_CONTEXT: undefined } })  // sinon le node --test imbriqué des plugins ne rapporte rien
}
const rapport = () => readFileSync(join(repo, 'resultats.xml'), 'utf8')

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'socle-ensemble-'))
  repo = join(tmp, 'extraction')
  execFileSync('git', ['clone', '-q', '--no-local', source, repo])
  base = git('rev-parse', 'HEAD').trim()
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test('la déclaration porte socle_liste avec {base} et jouer avec {fichiers}, ensemble', () => {
  const yaml = readFileSync(join(repo, '.sdlc.yaml'), 'utf8')
  assert.match(yaml, /^ {2}socle_liste:.*\{base\}/m)
  assert.match(yaml, /^ {2}jouer:.*\{fichiers\}/m)
})

test('un changement d un seul module rend les tests qui l atteignent et pas toute la suite', () => {
  reset()
  changer('packages/content/src/status.ts')
  const { lignes } = socle()
  assert.ok(lignes.includes('packages/content/test/status.test.ts'))
  assert.ok(lignes.includes('packages/content/test/modele-project-status.test.ts'))
  assert.ok(!lignes.includes('packages/content/test/containers.test.ts'), 'containers n atteint pas status')
  assert.ok(!lignes.includes('packages/schemas/test/gallery.test.ts'), 'gallery n atteint pas status')
  assert.ok(lignes.length < 400, `${lignes.length} lignes : presque toute la suite (plus de 1300 fichiers de test)`)
})

test('un fichier de test changé se rend lui-même', () => {
  reset()
  changer('packages/content/test/status.test.ts')
  assert.ok(socle().lignes.includes('packages/content/test/status.test.ts'))
})

test('une donnée de test que lit un test change son issue : ce test est dans le socle', () => {
  reset()
  const donnee = 'packages/content/test/fixtures/corpus/hand--crlf.md'
  changer(donnee, '\nligne ajoutee\n')
  assert.ok(socle().lignes.includes('packages/content/test/corpus.test.ts'))
})

test('la configuration de vitest change tous les tests vitest hors écran', () => {
  reset()
  changer('vitest.config.ts', '\n// x\n')
  const { lignes } = socle()
  for (const f of ['packages/content/test/containers.test.ts', 'packages/content/test/status.test.ts', 'packages/drivers/test/codex.test.ts', 'packages/schemas/test/gallery.test.ts']) {
    assert.ok(lignes.includes(f), `${f} manque après un changement de la configuration de vitest`)
  }
})

test('un changement du cadre commun rend tous les écrans', () => {
  reset()
  changer('packages/web/src/main.tsx', '\n// x\n')
  const tous = execFileSync('node', ['scripts/niveaux.mjs', '--fichiers-ecran'], { cwd: repo, encoding: 'utf8' }).trim().split('\n')
  assert.equal(tous.length, 58)
  const { lignes } = socle()
  const manquants = tous.filter((f) => !lignes.includes(f))
  assert.deepEqual(manquants, [])
})

test('la sortie est triée, un chemin par ligne, rien d autre, chaque ligne un fichier du dépôt', () => {
  reset()
  changer('packages/schemas/src/skin.ts')
  const { lignes, stdout } = socle()
  assert.ok(lignes.length > 0)
  assert.ok(stdout.endsWith('\n') && !stdout.endsWith('\n\n'))
  assert.deepEqual(lignes, [...lignes].sort())
  assert.equal(new Set(lignes).size, lignes.length)
  for (const l of lignes) assert.ok(/^[^\s/][^\s]*\.(test|ensemble\.test)\.(ts|tsx|js|mjs)$/.test(l), `ligne qui n est pas un chemin de test : ${l}`)
  for (const l of lignes) assert.ok(existsSync(join(repo, l)), `${l} n existe pas dans le dépôt`)
})

test('le socle se calcule sans installation, en moins de 10 minutes', () => {
  reset()
  changer('packages/content/src/status.ts')
  assert.ok(!existsSync(join(repo, 'node_modules')))
  const t0 = Date.now()
  socle()
  assert.ok(Date.now() - t0 < 600_000)
})

test('jouer une liste vide rend un rapport sans test et sortie 0, sans installation', () => {
  reset()
  assert.ok(!existsSync(join(repo, 'node_modules')))
  const r = jouer([])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(rapport(), /<testsuite [^>]*tests="0"/)
  assert.equal((rapport().match(/<testcase\b/g) ?? []).length, 0)
})

test('jouer la liste d un seul fichier est vert et son rapport ne compte que ce fichier', { timeout: 560_000 }, () => {
  reset()
  symlinkSync(join(source, 'node_modules'), join(repo, 'node_modules'))
  const r = jouer(['packages/content/test/status.test.ts'])
  assert.equal(r.status, 0, r.stdout.slice(-2000) + r.stderr)
  const xml = rapport()
  const classes = new Set([...xml.matchAll(/<testcase classname="([^"]*)"/g)].map((m) => m[1]))
  assert.deepEqual([...classes].sort(), ['etape', 'packages/content/test/status.test.ts'])
  const cas = [...xml.matchAll(/<testcase classname="packages\/content\/test\/status\.test\.ts"/g)].length
  assert.equal(cas, 6)
  assert.match(xml, /failures="0"/)
})

test('jouer une liste d un test vitest et d un test de plugin ne joue que ces deux fichiers', { timeout: 560_000 }, () => {
  reset()
  if (!existsSync(join(repo, 'node_modules'))) symlinkSync(join(source, 'node_modules'), join(repo, 'node_modules'))
  const r = jouer(['packages/content/test/status.test.ts', 'plugins/listening-post/test/tool.test.js'])
  assert.equal(r.status, 0, r.stdout.slice(-2000) + r.stderr)
  const xml = rapport()
  // node --test nomme ses cas `classname="test"` (comme la suite attestée) : les 4 cas de tool.test.js, les 6 de status.test.ts.
  assert.equal([...xml.matchAll(/<testcase [^>]*classname="test"/g)].length, 4)
  assert.equal([...xml.matchAll(/<testcase classname="packages\/content\/test\/status\.test\.ts"/g)].length, 6)
  const classes = new Set([...xml.matchAll(/classname="([^"]*)"/g)].map((m) => m[1]))
  assert.deepEqual([...classes].sort(), ['etape', 'packages/content/test/status.test.ts', 'test'])
})
