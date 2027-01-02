// Need (feature adestia-tests-ecrans-communs): in the socle, a change of one file shared by nearly all
// screens plays the shell's tests and witnesses, each screen that has tests keeping one; the level
// `fiche`, a page's file, a sentence one screen says and the test harness play as before.
// ecrans-communs-besoin.test.ts holds the rule on an example repository and the exact choice on this
// one; here are the cases of this repository it does not hold.
//
// Played on a clone of HEAD: the chain overlays the scripts and the map of origin/main on the tree it
// tests (AD-ecrans-sans-local-3), which would judge this branch by the rule it replaces.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { gitSync } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

const here = fileURLToPath(new URL('../../../', import.meta.url))
const APP = 'packages/web/src/app'
const I18N = `${APP}/i18n.ts`
const SHARED = [`${APP}/owners.ts`, `${APP}/styles/frame.css`, `${APP}/ui/Loading.tsx`]

interface Carte {
  ecrans: Record<string, { entrees?: string[] }>
  tests: Record<string, string[] | string>
  communs: Record<string, { tests: string[] }>
  temoins: Record<string, string>
}

let dir: string
let head: string
let map: Carte
let screenTests: string[]

const run = (...a: string[]) => spawnSync('node', ['scripts/niveaux.mjs', ...a], { cwd: dir, encoding: 'utf8' })
function lines(...a: string[]): string[] {
  const r = run(...a)
  expect(r.status, r.stderr).toBe(0)
  return r.stdout.split('\n').filter(Boolean)
}
const commit = (): string => {
  gitSync(dir, 'commit', '-qam', 'x')
  return gitSync(dir, 'rev-parse', 'HEAD').trim()
}
const change = (file: string) => appendFileSync(join(dir, file), '\n/* changed */\n')
const socleScreens = (base: string) => lines('--socle', base).filter((f) => screenTests.includes(f))
const testsOf = (screen: string) => Object.entries(map.tests).filter(([, ids]) => Array.isArray(ids) && ids.includes(screen)).map(([t]) => t)

// A base where `files` say a sentence of their own, then a head that only rewords it in i18n.ts.
function reword(files: string[]): string {
  const source = readFileSync(join(dir, I18N), 'utf8')
  const table = /\nconst FR\b[^\n]*\{\n/
  expect(source, 'the French table, to put our entry first').toMatch(table)
  writeFileSync(join(dir, I18N), source.replace(table, "$&  'Zz probe': 'Zz sonde',\n"))
  for (const f of files) appendFileSync(join(dir, f), "\nexport const zzProbe = () => t('Zz probe')\n")
  const base = commit()
  writeFileSync(join(dir, I18N), readFileSync(join(dir, I18N), 'utf8').replace('Zz sonde', 'Zz autre'))
  commit()
  return base
}

beforeAll(async () => {
  dir = join(await tmpDir('communs-ensemble-'), 'clone')
  execFileSync('git', ['clone', '-q', '--shared', here, dir])
  head = gitSync(dir, 'rev-parse', 'HEAD').trim()
  map = JSON.parse(readFileSync(join(dir, 'scripts/ecrans.json'), 'utf8')) as Carte
  screenTests = lines('--fichiers-ecran')
}, 60_000)
afterAll(cleanTmp)

describe('one shared file of this repository changed', { timeout: 60_000 }, () => {
  const changed = (file: string) => {
    gitSync(dir, 'reset', '-q', '--hard', head)
    change(file)
    commit()
  }

  it.each(SHARED)('%s: every screen that has tests keeps one of them in the socle', (file) => {
    changed(file)
    const played = socleScreens(head)
    const tested = Object.keys(map.ecrans).filter((s) => testsOf(s).length > 0)
    expect(tested.length).toBeGreaterThan(0)
    expect(tested.filter((s) => !testsOf(s).some((t) => played.includes(t)))).toEqual([])
  })

  it.each(SHARED)('%s: the level fiche still plays every screen test', (file) => {
    changed(file)
    const report = lines('--lister', 'fiche', head)
    const played = report.slice(report.indexOf("fichiers d'écran joués:") + 1, report.indexOf("fichiers d'écran laissés de côté:"))
    expect(played.map((l) => l.trim())).toEqual(screenTests)
  })
})

describe('what is not a file shared by the screens plays as before', { timeout: 60_000 }, () => {
  it("a page's own file plays the screen tests of its page", () => {
    gitSync(dir, 'reset', '-q', '--hard', head)
    change(`${APP}/Delegations.tsx`)
    commit()
    const played = socleScreens(head)
    expect(played).toEqual(lines('--liste', 'ecrans', head))
    expect(played).toEqual(expect.arrayContaining(testsOf('E-13')))
    expect(played.length).toBeLessThan(screenTests.length)
  })

  it.each(['packages/web/test/setup.ts', 'packages/web/test/charte-browser.ts'])('the test harness (%s) plays every screen test', (file) => {
    gitSync(dir, 'reset', '-q', '--hard', head)
    change(file)
    commit()
    expect(socleScreens(head)).toEqual(screenTests)
  })
})

describe('a sentence of i18n.ts', { timeout: 60_000 }, () => {
  it('said by the pages of all screens plays the texts tests and the witnesses', () => {
    gitSync(dir, 'reset', '-q', '--hard', head)
    const pages = new Set(Object.values(map.ecrans).flatMap((e) => e.entrees ?? []).filter((f) => /\.tsx?$/.test(f)))
    const base = reword([...pages])
    const undeclared = screenTests.filter((t) => map.tests[t] === undefined)
    const subjects = map.communs['textes']!.tests
    const allowed = [...subjects, ...Object.values(map.temoins), ...undeclared]
    const played = socleScreens(base)
    expect(played.filter((t) => !allowed.includes(t))).toEqual([])
    expect(played).toEqual(expect.arrayContaining(subjects))
    const said = Object.keys(map.ecrans).filter((s) => testsOf(s).length > 0 && map.ecrans[s]!.entrees?.some((f) => pages.has(f)))
    expect(said.filter((s) => !testsOf(s).some((t) => played.includes(t)))).toEqual([])
    expect(played.length).toBeLessThan(screenTests.length)
  })

  it('said by one screen plays all the tests of that screen', () => {
    gitSync(dir, 'reset', '-q', '--hard', head)
    const base = reword([`${APP}/Delegations.tsx`])
    const played = socleScreens(base)
    expect(played).toEqual(expect.arrayContaining(testsOf('E-13')))
    expect(played.length).toBeLessThan(screenTests.length)
  })
})

describe('the witness of the offline screen', { timeout: 60_000 }, () => {
  // E-21 is opened offline by besoin-charte-browser only: as its witness it stays played even if no
  // group of shared files names it.
  it('is the test that opens it, played even when no group names that test', () => {
    const offline = 'packages/web/test/besoin-charte-browser.test.ts'
    gitSync(dir, 'reset', '-q', '--hard', head)
    const without = structuredClone(map)
    for (const group of Object.values(without.communs)) group.tests = group.tests.filter((t) => t !== offline)
    writeFileSync(join(dir, 'scripts/ecrans.json'), JSON.stringify(without))
    const base = commit()
    change(`${APP}/owners.ts`)
    commit()
    expect(socleScreens(base)).toContain(offline)
  })
})

describe('a screen test absent from scripts/ecrans.json', { timeout: 120_000 }, () => {
  // Whoever adds a screen test declares it later: played everywhere, it is safe, and the map's guard
  // says nothing. The guard itself is run, in a clone, as the suite runs it.
  it('does not fail the guard of the map', () => {
    const probe = 'packages/web/test/zz-undeclared-browser.test.ts'
    gitSync(dir, 'reset', '-q', '--hard', head)
    writeFileSync(join(dir, probe), `import x from 'play${'wright'}'\n`)
    gitSync(dir, 'add', '--', probe)
    gitSync(dir, 'commit', '-qm', 'probe')
    expect(lines('--fichiers-ecran'), 'the probe counts as a screen test').toContain(probe)
    symlinkSync(join(here, 'node_modules'), join(dir, 'node_modules'))
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST')))
    const guard = 'packages/server/test/ecrans-temoins-garde.test.ts'
    const r = spawnSync(process.execPath, [join(here, 'node_modules/vitest/vitest.mjs'), 'run', '--root', dir, guard], { cwd: dir, env, encoding: 'utf8' })
    expect(r.status, r.stdout + r.stderr).toBe(0)
  })
})
