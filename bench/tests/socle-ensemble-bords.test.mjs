/**
 * Feature adestia-tests-par-impact, tests d'ensemble (bords et exclusions), écrits depuis le « Livre » de la fiche :
 * ce que `tests.socle_liste` rend pour un changement donné, sur une extraction de la tête sans installation.
 * Attendus écrits ici : un test qui n importe qu un TYPE du fichier changé n y est pas ; un test qui lit un fichier,
 * ou qui lance un script, y est ; les écrans touchés sont ceux de `--liste ecrans` et pas tous ; un fichier supprimé
 * est un doute (dans le socle). Lancé à la main : node --test bench/tests/socle-ensemble-bords.test.mjs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const source = process.env.ADESTIA_SOURCE ?? resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let tmp, repo, base
const git = (...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' })
const reset = () => { git('reset', '-q', '--hard', base); git('clean', '-qfd') }
const changer = (fichier, texte = '\n// changement\n') => {
  appendFileSync(join(repo, fichier), texte)
  git('commit', '-qam', 'changement')
}
const commande = (cle) => {
  const ligne = readFileSync(join(repo, '.sdlc.yaml'), 'utf8').split('\n').find((l) => l.trim().startsWith(`${cle}:`))
  assert.ok(ligne, `.sdlc.yaml ne déclare pas tests.${cle}`)
  return ligne.trim().slice(cle.length + 1).replace(/#.*$/, '').trim().replace('{base}', base)
}
const socle = () => {
  const r = spawnSync('sh', ['-c', commande('socle_liste')], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n')
}
const ecrans = () => {
  const r = spawnSync('sh', ['-c', commande('ecrans_liste')], { cwd: repo, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout === '' ? [] : r.stdout.replace(/\n$/, '').split('\n')
}

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'socle-bords-'))
  repo = join(tmp, 'extraction')
  execFileSync('git', ['clone', '-q', '--no-local', source, repo])
  // Le dépôt d exemple : un module, un test qui en importe une valeur, un test qui n en importe qu un type,
  // un test qui lit un fichier de données, un test qui lance un script. Committé AVANT la base.
  const dir = join(repo, 'packages/content')
  writeFileSync(join(dir, 'src/zz-socle.ts'), 'export type ZzForme = { a: number }\nexport const zzValeur = 1\n')
  writeFileSync(join(dir, 'test/zz-valeur.test.ts'), "import { expect, it } from 'vitest'\nimport { zzValeur } from '../src/zz-socle.js'\nit('v', () => { expect(zzValeur).toBe(1) })\n")
  writeFileSync(join(dir, 'test/zz-type.test.ts'), "import { expect, it } from 'vitest'\nimport type { ZzForme } from '../src/zz-socle.js'\nit('t', () => { const x: ZzForme = { a: 1 }; expect(x.a).toBe(1) })\n")
  mkdirSync(join(dir, 'test/zz-donnees'), { recursive: true })
  writeFileSync(join(dir, 'test/zz-donnees/entree.txt'), 'un\n')
  writeFileSync(join(dir, 'test/zz-lit.test.ts'), "import { readFileSync } from 'node:fs'\nimport { expect, it } from 'vitest'\nit('l', () => { expect(readFileSync(new URL('./zz-donnees/entree.txt', import.meta.url), 'utf8')).toMatch(/un/) })\n")
  writeFileSync(join(repo, 'scripts/zz-outil.mjs'), 'console.log("ok")\n')
  writeFileSync(join(dir, 'test/zz-lance.test.ts'), "import { execFileSync } from 'node:child_process'\nimport { expect, it } from 'vitest'\nit('x', () => { expect(execFileSync('node', ['scripts/zz-outil.mjs'], { encoding: 'utf8' })).toMatch(/ok/) })\n")
  git('add', '-A')
  git('commit', '-qm', 'exemple')
  base = git('rev-parse', 'HEAD').trim()
})
after(() => rmSync(tmp, { recursive: true, force: true }))

test('un test qui lit le fichier changé est dans le socle', () => {
  reset()
  changer('packages/content/test/zz-donnees/entree.txt', 'deux\n')
  assert.ok(socle().includes('packages/content/test/zz-lit.test.ts'))
})

test('un test qui lance le script changé est dans le socle', () => {
  reset()
  changer('scripts/zz-outil.mjs', '// x\n')
  assert.ok(socle().includes('packages/content/test/zz-lance.test.ts'))
})

test('un test qui n importe que le type du module changé n est pas dans le socle, celui qui en importe la valeur y est', () => {
  reset()
  changer('packages/content/src/zz-socle.ts', '// x\n')
  const lignes = socle()
  assert.ok(lignes.includes('packages/content/test/zz-valeur.test.ts'))
  assert.ok(!lignes.includes('packages/content/test/zz-type.test.ts'), 'import type seul : l issue du test ne change pas')
})

test('un fichier supprimé que des tests importaient laisse ces tests dans le socle', () => {
  reset()
  git('rm', '-q', 'packages/content/src/zz-socle.ts')
  git('commit', '-qm', 'suppression')
  assert.ok(socle().includes('packages/content/test/zz-valeur.test.ts'))
})

test('un changement qui ne touche aucun test ni module les atteignant rend un socle sans les tests d exemple', () => {
  reset()
  changer('packages/content/src/status.ts')
  const lignes = socle()
  for (const f of ['zz-valeur', 'zz-type', 'zz-lit', 'zz-lance']) assert.ok(!lignes.includes(`packages/content/test/${f}.test.ts`), f)
})

test('un seul écran touché : le socle rend les tests de cet écran, comme --liste ecrans, et pas les 58 tests d écran', () => {
  reset()
  changer('packages/web/src/app/Preferences.tsx', '\n// x\n')
  const tous = execFileSync('node', ['scripts/niveaux.mjs', '--fichiers-ecran'], { cwd: repo, encoding: 'utf8' }).trim().split('\n')
  const touches = ecrans()
  assert.ok(touches.length > 0 && touches.length < tous.length, `${touches.length} écrans sur ${tous.length}`)
  const lignes = socle()
  for (const f of touches) assert.ok(lignes.includes(f), `${f} (écran touché) manque`)
  const rendus = tous.filter((f) => lignes.includes(f))
  assert.ok(rendus.length < tous.length, 'tous les tests d écran rendus pour un seul écran touché')
})
