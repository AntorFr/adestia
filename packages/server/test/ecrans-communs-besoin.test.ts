// Need (task adestia-tests-ecrans-communs-regle, AD-ecrans-communs-1 and 2): in the socle, a shared file
// plays the tests of its group and one witness per screen; a doubt, and the other levels, play as before.
//
// The script played is the one HEAD commits (`git show`, or a clone of HEAD), never the file of the working
// tree: the chain overlays scripts/niveaux.mjs and scripts/ecrans.json with those of origin/main
// (AD-ecrans-sans-local-3), which would judge this branch by the rule it replaces.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const here = fileURLToPath(new URL('../../../', import.meta.url))
const dirs: string[] = []
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'communs-'))
  dirs.push(d)
  return d
}

function depot(dir: string) {
  const git = (...a: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' })
  const write = (f: string, text: string) => {
    mkdirSync(dirname(join(dir, f)), { recursive: true })
    writeFileSync(join(dir, f), text)
  }
  const commit = () => {
    git('add', '-A', '--', '.')
    git('commit', '-qm', 'x', '--allow-empty')
    return git('rev-parse', 'HEAD').trim()
  }
  const run = (...a: string[]) => spawnSync('node', ['scripts/niveaux.mjs', ...a], { cwd: dir, encoding: 'utf8' })
  const lines = (...a: string[]) => {
    const r = run(...a)
    expect(r.status, r.stderr).toBe(0)
    return r.stdout.split('\n').filter(Boolean)
  }
  return { git, write, commit, run, lines }
}

// --- the rule, on an example repository ---------------------------------------------------------
// Six screens, ten screen tests. `all.ts` is imported by every page, `huit.ts` by the pages of 8 tests
// out of 10, `sept.ts` by those of 7, `both.ts` by every page and is also an entry of E-1.
const APP = 'packages/web/src/app'
const T = (n: string) => `packages/web/test/${n}.test.ts`
const TESTS: Record<string, string> = { a1: 'E-1', a2: 'E-1', b1: 'E-2', b2: 'E-2', c1: 'E-3', c2: 'E-3', d1: 'E-4', e1: 'E-5', f1: 'E-6', f2: 'E-6' }
const EVERY = Object.keys(TESTS).map(T)
const PAGES = [1, 2, 3, 4, 5, 6]
const WITNESS = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1']
const REDUCED = [...WITNESS, 'f2'].map(T).sort() // f2 is the subject of the group
const I18N = `${APP}/i18n.ts`
const CSS = `${APP}/styles/components.css`
const SCREEN_SOURCE = `import x from 'play${'wright'}'\n`

interface Map_ {
  ecrans: Record<string, { entrees: string[] }>
  tests: Record<string, string[] | string>
  communs?: Record<string, { fichiers: string[]; tests: string[] }>
  temoins?: Record<string, string>
}
const carte = (): Map_ => ({
  ecrans: Object.fromEntries(PAGES.map((n) => [`E-${n}`, { entrees: [`${APP}/P${n}.tsx`, ...(n === 1 ? [`${APP}/both.ts`] : [])] }])),
  tests: Object.fromEntries(Object.entries(TESTS).map(([n, id]) => [T(n), [id]])),
  communs: { g: { fichiers: [`${APP}/all.ts`, `${APP}/huit.ts`, `${APP}/sept.ts`, `${APP}/both.ts`, CSS, I18N], tests: [T('f2')] } },
  temoins: Object.fromEntries(WITNESS.map((n) => [TESTS[n], T(n)])),
})
const i18n = (entries: Record<string, string>) =>
  `const FR: Readonly<Record<string, string>> = {\n${Object.entries(entries).map(([k, v]) => `  '${k}': '${v}',`).join('\n')}\n}\n`
const PHRASES = { Everywhere: 'Partout', Once: 'Une fois', Nobody: 'Personne' }
const STYLES = ':root { --x: 1 }\n.adestia-btn { color: red }\n.adestia-nobody { color: red }\n'

describe('the socle of a shared file, on an example repository', () => {
  let d: ReturnType<typeof depot>
  let dir: string
  let empty: string

  beforeAll(() => {
    dir = tmp()
    d = depot(dir)
    d.git('init', '-q')
    d.write('scripts/niveaux.mjs', execFileSync('git', ['show', 'HEAD:scripts/niveaux.mjs'], { cwd: here, encoding: 'utf8' }))
    d.write(`${APP}/App.tsx`, 'export default 1\n')
    for (const n of PAGES) {
      const imports = ['all', 'both', ...(n <= 5 ? ['huit'] : []), ...(n <= 4 ? ['sept'] : [])]
      d.write(`${APP}/P${n}.tsx`, `${imports.map((f) => `import './${f}'`).join('\n')}\nt('Everywhere')\nc('adestia-btn')\n${n === 1 ? "t('Once')\n" : ''}`)
    }
    for (const f of ['all', 'huit', 'sept', 'both']) d.write(`${APP}/${f}.ts`, 'export const v = 1\n')
    d.write(I18N, i18n(PHRASES))
    d.write(CSS, STYLES)
    for (const n of Object.keys(TESTS)) d.write(T(n), SCREEN_SOURCE)
    d.write('scripts/ecrans.json', JSON.stringify(carte()))
    empty = d.commit()
  })

  // A base holding `map` (and `before`), then one commit of changes; the socle since that base.
  function socle(changes: Record<string, string | null>, map: Map_ = carte(), before: Record<string, string | null> = {}) {
    d.git('reset', '-q', '--hard', empty)
    const apply = (files: Record<string, string | null>) => {
      for (const [f, text] of Object.entries(files)) {
        if (text === null) unlinkSync(join(dir, f))
        else d.write(f, text)
      }
    }
    apply({ ...before, 'scripts/ecrans.json': JSON.stringify(map) })
    const base = d.commit()
    apply(changes)
    d.commit()
    return { base, screens: d.lines('--socle', base) }
  }
  const touch = (name: string) => ({ [`${APP}/${name}.ts`]: 'export const v = 2\n' })
  const names = (...n: string[]) => n.map(T).sort()

  it('a file of every screen plays the subjects of its group and one witness per screen', () => {
    expect(socle(touch('all')).screens).toEqual(REDUCED)
  })

  it('the levels ecrans and fiche keep every screen test of that file', () => {
    const { base } = socle(touch('all'))
    expect(d.lines('--liste', 'ecrans', base)).toEqual([...EVERY].sort())
    const fiche = d.lines('--lister', 'fiche', base)
    const played = fiche.slice(fiche.indexOf("fichiers d'écran joués:") + 1, fiche.indexOf("fichiers d'écran laissés de côté:"))
    expect(played.map((l) => l.trim())).toEqual([...EVERY].sort())
  })

  it('reduces from 80 % of the screen tests, not below', () => {
    expect(socle(touch('huit')).screens).toEqual(names('a1', 'b1', 'c1', 'd1', 'e1', 'f2'))
    expect(socle(touch('sept')).screens).toEqual(names('a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1'))
  })

  it('keeps every test of the screen that names the file among its entries', () => {
    expect(socle(touch('both')).screens).toEqual([...REDUCED, T('a2')].sort())
  })

  it('keeps every test of a screen without a valid witness', () => {
    const none = carte()
    delete none.temoins?.['E-2']
    expect(socle(touch('all'), none).screens).toEqual([...REDUCED, T('b2')].sort())
    const wrong = carte()
    wrong.temoins = { ...wrong.temoins, 'E-3': T('a1') }
    expect(socle(touch('all'), wrong).screens).toEqual([...REDUCED, T('c2')].sort())
  })

  it('always plays a screen test absent from the map', () => {
    expect(socle(touch('all'), carte(), { [T('new')]: SCREEN_SOURCE }).screens).toEqual([...REDUCED, T('new')].sort())
  })

  it('plays a « toujours » test only as a subject', () => {
    const map = carte()
    map.tests[T('whole')] = 'toujours'
    const before = { [T('whole')]: SCREEN_SOURCE }
    expect(socle(touch('all'), map, before).screens).toEqual(REDUCED)
    map.communs?.['g']?.tests.push(T('whole'))
    expect(socle(touch('all'), map, before).screens).toEqual([...REDUCED, T('whole')].sort())
  })

  it('still plays all the tests of the screens another changed file touches', () => {
    const changed = { ...touch('all'), [T('b2')]: `${SCREEN_SOURCE}// changed\n` }
    expect(socle(changed).screens).toEqual([...REDUCED, T('b2')].sort())
    const page = { ...touch('all'), [`${APP}/P3.tsx`]: "import './all'\n" }
    expect(socle(page).screens).toEqual([...REDUCED, T('c2')].sort())
  })

  it.each([
    ['a deleted shared file', { [`${APP}/all.ts`]: null }],
    ['a file nothing places, beside a shared one', { ...touch('all'), 'packages/web/vite.config.ts': 'export default {}\n' }],
    ['a sentence nobody cites', { [I18N]: i18n({ ...PHRASES, Nobody: 'x' }) }],
    ['a change of i18n.ts outside its entries', { [I18N]: `export const more = 1\n${i18n(PHRASES)}` }],
    ['an i18n.ts that cannot be read', { [I18N]: "const FR = {\n  'Everywhere': oops(),\n}\n" }],
    ['a style rule without a class', { [CSS]: STYLES.replace('--x: 1', '--x: 2') }],
    ['a style class nobody cites', { [CSS]: STYLES.replace('.adestia-nobody { color: red', '.adestia-nobody { color: blue') }],
    ['a stylesheet that cannot be read', { [CSS]: '.adestia-btn { color: red\n' }],
  ])('in doubt reduces nothing: %s', (_name, changes) => {
    expect(socle(changes).screens).toEqual([...EVERY].sort())
  })

  it('reduces a sentence or a style class that every screen cites', () => {
    expect(socle({ [I18N]: i18n({ ...PHRASES, Everywhere: 'Ailleurs' }) }).screens).toEqual(REDUCED)
    expect(socle({ [CSS]: STYLES.replace('.adestia-btn { color: red', '.adestia-btn { color: blue') }).screens).toEqual(REDUCED)
  })

  it('plays all the tests of the only screen that cites the changed sentence', () => {
    expect(socle({ [I18N]: i18n({ ...PHRASES, Once: 'x' }) }).screens).toEqual(names('a1', 'a2'))
  })

  it('without communs, plays what it played', () => {
    const map = carte()
    delete map.communs
    expect(socle(touch('all'), map).screens).toEqual([...EVERY].sort())
  })

  function verify(map: Map_) {
    d.git('reset', '-q', '--hard', empty)
    d.write('scripts/ecrans.json', JSON.stringify(map))
    const r = d.run('--verifier')
    return { status: r.status, out: r.stdout + r.stderr }
  }

  it('--verifier accepts a true map, and a screen without any test', () => {
    const map = carte()
    map.ecrans['E-9'] = { entrees: [`${APP}/P1.tsx`] }
    expect(verify(map)).toMatchObject({ status: 0 })
  })

  it.each<[string, (m: Map_) => void, string]>([
    ['a screen that has tests and no witness', (m) => delete m.temoins?.['E-4'], 'E-4'],
    ['a witness that does not declare its screen', (m) => (m.temoins!['E-4'] = T('a1')), 'E-4'],
    ['a witness that is not a screen test', (m) => (m.temoins!['E-4'] = `${APP}/all.ts`), 'E-4'],
    ['a witness for an unknown screen', (m) => (m.temoins!['E-77'] = T('a1')), 'E-77'],
    ['a shared file that does not exist', (m) => m.communs!['g']!.fichiers.push(`${APP}/gone.ts`), 'gone.ts'],
    ['a shared folder that does not exist', (m) => m.communs!['g']!.fichiers.push(`${APP}/gone/`), 'gone/'],
    ['a subject that is not a screen test', (m) => m.communs!['g']!.tests.push(`${APP}/all.ts`), 'all.ts'],
  ])('--verifier refuses %s, naming it', (_name, break_, named) => {
    const map = carte()
    break_(map)
    const r = verify(map)
    expect(r.status).toBe(1)
    expect(r.out).toContain(named)
  })
})

// --- the real map and the real sources ----------------------------------------------------------
describe('the socle of a shell file, a style and a component of this repository', () => {
  let d: ReturnType<typeof depot>
  let dir: string
  let head: string
  let map: Required<Map_>
  let screenTests: string[]

  beforeAll(() => {
    dir = join(tmp(), 'clone')
    execFileSync('git', ['clone', '-q', '--shared', here, dir])
    d = depot(dir)
    head = d.git('rev-parse', 'HEAD').trim()
    map = JSON.parse(readFileSync(join(dir, 'scripts/ecrans.json'), 'utf8')) as Required<Map_>
    screenTests = d.lines('--fichiers-ecran')
  }, 60_000)

  // One file of the real sources changed (or deleted), and the screen tests of the socle since HEAD.
  function screensAfter(file: string, text?: (old: string) => string | null) {
    d.git('reset', '-q', '--hard', head)
    const next = (text ?? ((old) => `${old}\n/* changed */\n`))(readFileSync(join(dir, file), 'utf8'))
    if (next === null) unlinkSync(join(dir, file))
    else d.write(file, next)
    d.commit()
    return d.lines('--socle', head).filter((f) => screenTests.includes(f))
  }

  it.each([
    ['coque', 'packages/web/src/app/owners.ts'],
    ['styles', 'packages/web/src/app/styles/frame.css'],
    ['composants', 'packages/web/src/app/ui/Loading.tsx'],
  ])('%s: exactly the declared tests of the group and the witnesses', (group, file) => {
    const tested = new Set(Object.values(map.tests).filter(Array.isArray).flat())
    const witnesses = [...tested].map((id) => map.temoins[id])
    const undeclared = screenTests.filter((t) => map.tests[t] === undefined)
    const expected = [...new Set([...map.communs[group]!.tests, ...witnesses, ...undeclared])].sort()
    const played = screensAfter(file)
    expect(played).toEqual(expected)
    expect(played.length).toBeLessThan(screenTests.length)
  }, 60_000)

  it.each<[string, string, ((old: string) => string | null)?]>([
    ['the fake engine of the bench', 'bench/fake-engine.mjs'],
    ['a file nothing places', 'packages/web/vite.config.ts'],
    ['a deleted shared file', 'packages/web/src/app/owners.ts', () => null],
    ['an i18n.ts that cannot be read', I18N, (old) => `${old}\nconst FR = {\n  'Broken': oops(),\n}\n`],
  ])('%s still plays every screen test', (_name, file, text) => {
    expect(screensAfter(file, text)).toEqual(screenTests)
  }, 60_000)
})
