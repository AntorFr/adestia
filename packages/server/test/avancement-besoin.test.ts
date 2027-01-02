// Need (AD-avancement-1 to 3): the suite and `jouer` write resultats-avancement.xml file by file, a
// cut run keeps the finished files and names the running ones, `--faits` leaves finished files out
// while the steps replay, and `.sdlc.yaml` declares it the way the chain requires.
//
// The scripts are read from HEAD with `git show`: the chain overlays those of origin/main on the tree
// it tests (AD-ecrans-sans-local-3). They are played for real in a small example repository; `npm`,
// the built server, the browser install and `curl` are stubbed, vitest and `node --test` are real.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { cleanTmp, tmpDir } from './support/tmp.js'

const here = fileURLToPath(new URL('../../../', import.meta.url))
const head = (path: string) => execFileSync('git', ['show', `HEAD:${path}`], { cwd: here, encoding: 'utf8' })
// Written in two pieces: naming the browser tool in clear would make this file a screen test.
const BROWSER_CORE = `${['play', 'wright'].join('')}-core`
const REPORT = 'resultats-avancement.xml'

function put(root: string, path: string, body: string, mode?: number): void {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), body)
  if (mode) chmodSync(join(root, path), mode)
}

async function example(files: Record<string, string>): Promise<string> {
  const root = join(await tmpDir('avancement-'), 'repo')
  for (const s of ['avancement.mjs', 'avancement-vitest.mjs', 'jouer.sh', 'jouer-plan.mjs', 'suite-attestee.sh', 'suite-rapport.mjs'])
    put(root, `scripts/${s}`, head(`scripts/${s}`), 0o755)
  put(root, 'package.json', '{"type":"module"}')
  put(root, 'vitest.config.mjs', "export default { test: { include: ['packages/*/test/**/*.test.ts'] } }\n")
  put(root, `plugins/web/node_modules/${BROWSER_CORE}/cli.js`, '')
  put(root, 'packages/server/bin/adestia.js', 'setInterval(() => {}, 1000)\n')
  put(root, 'bin-stubs/npm', '#!/bin/sh\necho "npm $*" >> "$STEPS_LOG"\n', 0o755)
  put(root, 'bin-stubs/curl', '#!/bin/sh\nexit 0\n', 0o755)
  for (const [p, body] of Object.entries(files)) put(root, p, body)
  symlinkSync(join(here, 'node_modules'), join(root, 'node_modules'))
  return root
}

const env = (root: string) => {
  const e: NodeJS.ProcessEnv = { ...process.env, PATH: `${root}/bin-stubs:${process.env.PATH}`, STEPS_LOG: join(root, 'steps.log') }
  // What the outer runner hands down would change the inner runs.
  for (const k of Object.keys(e)) if (k.startsWith('VITEST') || k === 'NODE_TEST_CONTEXT') delete e[k]
  return e
}

function play(root: string, script: 'jouer' | 'suite', list?: string[]) {
  if (list) put(root, 'list.txt', list.map((f) => `${f}\n`).join(''))
  const args = script === 'jouer' ? ['scripts/jouer.sh', 'list.txt'] : ['scripts/suite-attestee.sh', ...(list ? ['--faits', 'list.txt'] : [])]
  const r = spawnSync('sh', args, { cwd: root, env: env(root), encoding: 'utf8', timeout: 150_000 })
  return { status: r.status, out: r.stdout + r.stderr }
}

type Case = { classname: string; name: string; outcome: 'passed' | 'failed' | 'skipped' }
const attr = (tag: string, n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(tag)?.[1] ?? ''
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
function casesOf(xml: string): Case[] {
  return (xml.match(/<testcase\b(?:[^>"]|"[^"]*")*?(?:\/>|>[\s\S]*?<\/testcase>)/g) ?? []).map((c) => {
    const open = /^<testcase\b(?:[^>"]|"[^"]*")*>/.exec(c)![0]
    return {
      classname: decode(attr(open, 'classname')),
      name: decode(attr(open, 'name')),
      outcome: /<(failure|error)\b/.test(c) ? 'failed' : /<skipped\b/.test(c) ? 'skipped' : 'passed',
    }
  })
}
const report = (root: string) => (existsSync(join(root, REPORT)) ? readFileSync(join(root, REPORT), 'utf8') : '')
const blocks = (xml: string) =>
  new Map([...xml.matchAll(/<testsuite name="([^"]*)" time="[^"]*">\n([\s\S]*?)<\/testsuite>\n/g)].map((m) => [m[1]!, casesOf(m[2]!)]))
const running = (xml: string) => [...xml.matchAll(/<!-- en jeu : (.*?) -->/g)].map((m) => m[1]!)
const sorted = (cases: Case[]) => cases.map((c) => `${c.classname} | ${c.name} | ${c.outcome}`).sort()
const results = (root: string) => casesOf(readFileSync(join(root, 'resultats.xml'), 'utf8'))

const V = "import { describe, it, expect, beforeAll, afterAll } from 'vitest'\n"
const N = "import { describe, it, before, after } from 'node:test'\nimport assert from 'node:assert/strict'\n"

describe('`jouer:` on a list mixing the four kinds', { timeout: 200_000 }, () => {
  const green = {
    'packages/server/test/green.test.ts': `${V}describe('outer', () => { it('says "a > b"', () => {}); it.skip('later', () => {}) })\n`,
    'plugins/p/test/green.test.js': `${N}describe('group', () => { it('a', () => {}) })\nit('B(3) -> "x"', () => {})\nit('B(4)', { skip: true }, () => {})\n`,
    'plugins/test/shared.test.js': `${N}it('shared', () => {})\n`,
    'plugins/web/test-navigateur/green.test.js': `${N}it('web', () => {})\n`,
    'bench/tests/green.test.mjs': `${N}it('guard', () => {})\n`,
  }
  const red = {
    'packages/server/test/red.test.ts': `${V}it('no', () => { expect(1).toBe(2) })\n`,
    'packages/server/test/dead.test.ts': `${V}import './absent.js'\nit('never', () => {})\n`,
    'packages/server/test/before-hook.test.ts': `${V}beforeAll(() => { throw new Error('setup') })\nit('unreached', () => {})\n`,
    'packages/server/test/after-hook.test.ts': `${V}describe('s', () => { afterAll(() => { throw new Error('teardown') }); it('fine', () => {}) })\n`,
    'plugins/p/test/red.test.js': `${N}it('no', () => assert.equal(1, 2))\n`,
    'plugins/p/test/dead.test.js': "import './absent.js'\n",
    'plugins/p/test/killed.test.js': `${N}it('dies', () => process.kill(process.pid, 'SIGKILL'))\n`,
    // A top-level hook: `node --test` fails the file. (Inside a `describe`, Node itself calls it green.)
    'plugins/p/test/after-hook.test.js': `${N}after(() => { throw new Error('teardown') })\nit('fine', () => {})\n`,
    'plugins/web/test-navigateur/red.test.js': `${N}it('no', () => assert.equal(1, 2))\n`,
    'bench/tests/red.test.mjs': `${N}before(() => { throw new Error('setup') })\nit('unreached', () => {})\n`,
  }
  const all = { ...green, ...red }
  let root: string
  let status: number | null
  let found: Map<string, Case[]>

  beforeAll(async () => {
    root = await example(all)
    status = play(root, 'jouer', Object.keys(all)).status
    found = blocks(report(root))
  }, 200_000)
  afterAll(cleanTmp)

  it('names every file of the list by its path, and no other', () => {
    expect([...found.keys()].sort()).toEqual(Object.keys(all).sort())
    expect(status).not.toBe(0)
  })

  it('holds exactly the cases of resultats.xml, steps excepted', () => {
    expect(sorted([...found.values()].flat())).toEqual(sorted(results(root).filter((c) => c.classname !== 'etape')))
    expect([...found.values()].flat().filter((c) => c.classname === 'etape')).toEqual([])
    expect(found.get('plugins/p/test/green.test.js')!.map((c) => `${c.name} ${c.outcome}`).sort()).toEqual(
      ['B(3) -> "x" passed', 'B(4) skipped', 'a passed'].map((s) => s.replace(/"/g, '&quot;')).sort(),
    )
  })

  it('keeps the green files green', () => {
    for (const f of Object.keys(green)) expect(found.get(f)?.filter((c) => c.outcome === 'failed'), f).toEqual([])
  })

  it.each(Object.keys(red))('%s is never green', (f) => {
    expect(found.get(f)?.some((c) => c.outcome === 'failed')).toBe(true)
  })

  it('writes no progress report for an empty list, and removes the previous one', () => {
    expect(report(root)).not.toBe('')
    expect(play(root, 'jouer', []).status).toBe(0)
    expect(existsSync(join(root, REPORT))).toBe(false)
  })
})

describe('a vitest file whose own process is killed', { timeout: 200_000 }, () => {
  afterAll(cleanTmp)

  it('is never green: named as running, without a passing block', async () => {
    const killed = 'packages/server/test/killed.test.ts'
    const root = await example({ [killed]: `${V}it('dies', () => { process.kill(process.pid, 'SIGKILL') })\n` })
    const r = play(root, 'jouer', [killed])
    expect(r.status, r.out).not.toBe(0)
    expect(running(report(root))).toEqual([killed])
    const block = blocks(report(root)).get(killed)
    expect(block === undefined || block.some((c) => c.outcome === 'failed')).toBe(true)
  }, 180_000)
})

/** Starts the level, waits for what the report must hold while the slow file runs, then SIGKILLs the group. */
async function cut(root: string, args: string[], ready: (xml: string) => boolean): Promise<string> {
  const child = spawn('sh', args, { cwd: root, env: env(root), detached: true, stdio: 'ignore' })
  const ended = new Promise((ok) => child.on('close', ok))
  let exited = false
  void ended.then(() => { exited = true })
  try {
    const limit = Date.now() + 90_000
    while (!ready(report(root))) {
      if (exited || Date.now() > limit) throw new Error(`the report never got there:\n${report(root)}`)
      await new Promise((ok) => setTimeout(ok, 100))
    }
  } finally {
    if (!exited) process.kill(-child.pid!, 'SIGKILL')
    await ended
  }
  return report(root)
}

// A slow file waits until `go` exists: slow while the run is cut, quick when replayed.
const slowBody = (kind: 'vitest' | 'node') =>
  `${kind === 'vitest' ? V : N}import { existsSync } from 'node:fs'\nit('slow', ${kind === 'vitest' ? '{ timeout: 120000 }, ' : ''}async () => { while (!existsSync('go')) await new Promise((ok) => setTimeout(ok, 100)) })\n`
const quick = (kind: 'vitest' | 'node') => `${kind === 'vitest' ? V : N}it('quick', () => {})\n`

for (const kind of ['vitest', 'node'] as const) {
  const dir = kind === 'vitest' ? 'packages/server/test' : 'plugins/p/test'
  const ext = kind === 'vitest' ? 'test.ts' : 'test.js'
  const first = `${dir}/a-first.${ext}`
  const slow = `${dir}/m-slow.${ext}`
  const last = `${dir}/z-last.${ext}`
  const other = kind === 'vitest' ? 'plugins/p/test/other.test.js' : 'packages/server/test/other.test.ts'
  const guards = ['bench/tests/doc-besoin.test.mjs', 'bench/tests/bench-once.test.mjs']
  const web = 'plugins/web/test-navigateur/web.test.js'
  const files = {
    [first]: quick(kind), [slow]: slowBody(kind), [last]: quick(kind),
    [other]: quick(kind === 'vitest' ? 'node' : 'vitest'),
    [web]: quick('node'), [guards[0]!]: quick('node'), [guards[1]!]: quick('node'),
    'plugins/test/shared.test.js': quick('node'),
  }

  describe(`a run cut by SIGKILL while a slow ${kind} file is in play`, { timeout: 200_000 }, () => {
    const ready = (xml: string) => blocks(xml).has(first) && blocks(xml).has(last) && running(xml).includes(slow)
    const unfinished = (xml: string) => running(xml).filter((f) => !blocks(xml).has(f))
    const whole = (xml: string) => {
      expect(xml.match(/<testsuite\b/g)?.length ?? 0).toBe(blocks(xml).size)
      expect(xml.endsWith('\n')).toBe(true)
      for (const cases of blocks(xml).values()) expect(cases.map((c) => c.outcome)).toEqual(['passed'])
    }

    let root: string
    beforeAll(async () => { root = await example(files) }, 60_000)
    afterAll(cleanTmp)

    it('`jouer:` keeps the finished files, even after the slow one, and names the slow one', async () => {
      put(root, 'list.txt', [first, slow, last].join('\n'))
      const xml = await cut(root, ['scripts/jouer.sh', 'list.txt'], ready)
      expect([...blocks(xml).keys()].sort()).toEqual([first, last])
      expect(unfinished(xml)).toEqual([slow])
      whole(xml)
    })

    it('the suite does the same, and replayed with --faits plays only the rest, steps included', async () => {
      const xml = await cut(root, ['scripts/suite-attestee.sh'], ready)
      expect(unfinished(xml)).toEqual([slow])
      expect(blocks(xml).has(slow)).toBe(false)
      whole(xml)
      const done = [...blocks(xml).keys()]

      put(root, 'go', '')
      put(root, 'steps.log', '')
      const again = play(root, 'suite', done)
      expect(again.status, again.out).toBe(0)
      const replayed = [...blocks(report(root)).keys()]
      expect(replayed.sort()).toEqual(Object.keys(files).filter((f) => !done.includes(f)).sort())
      expect(results(root).filter((c) => c.outcome !== 'passed')).toEqual([])
      expect(results(root).filter((c) => c.classname !== 'etape')).toHaveLength(replayed.length)
      steps()
    })

    function steps() {
      expect(results(root).filter((c) => c.classname === 'etape').map((c) => c.name).sort()).toEqual(
        ['boot', 'build', 'install', 'install-web', 'lint', 'typecheck'],
      )
      const log = readFileSync(join(root, 'steps.log'), 'utf8')
      for (const s of ['npm ci', 'npm run typecheck', 'npm run lint', 'npm run build']) expect(log).toContain(s)
    }

    it('with every file done, plays the steps alone and exits 0', () => {
      put(root, 'steps.log', '')
      const r = play(root, 'suite', Object.keys(files))
      expect(r.status, r.out).toBe(0)
      expect(report(root)).toBe('')
      expect(results(root).filter((c) => c.classname !== 'etape')).toEqual([])
      steps()
    })

    it.each([['an empty list', 'list.txt'], ['a missing list', 'absent.txt']])('with %s, plays everything', (_label, list) => {
      put(root, 'list.txt', '')
      const r = spawnSync('sh', ['scripts/suite-attestee.sh', '--faits', list], { cwd: root, env: env(root), encoding: 'utf8', timeout: 150_000 })
      expect(r.status, r.stdout + r.stderr).toBe(0)
      expect([...blocks(report(root)).keys()].sort()).toEqual(Object.keys(files).sort())
    })
  })
}

describe('`niveaux.mjs fiche <base> --faits <list>`', () => {
  afterAll(cleanTmp)

  it('hands the list to the suite', async () => {
    const root = join(await tmpDir('faits-'), 'clone')
    execFileSync('git', ['clone', '-q', '--shared', here, root])
    put(root, 'scripts/suite-attestee.sh', 'printf "%s\\n" "$@" > received\n')
    const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
    const r = spawnSync('node', ['scripts/niveaux.mjs', 'fiche', base, '--faits', 'done.txt'], { cwd: root, encoding: 'utf8' })
    expect(r.status, r.stderr).toBe(0)
    const [option, list] = readFileSync(join(root, 'received'), 'utf8').split('\n')
    expect(option).toBe('--faits')
    expect(list).toMatch(/\/clone\/done\.txt$/)
  }, 60_000)
})

describe('.sdlc.yaml declares the progress report as the chain requires', () => {
  const tests = parse(readFileSync(join(here, '.sdlc.yaml'), 'utf8')).tests as Record<string, string> & { outillage: string[] }

  it('declares `avancement` with `jouer:`, and {faits} in `commande:` and `fiche:` only', () => {
    expect(tests.jouer).toBeTruthy()
    expect(tests.commande).toContain('{faits}')
    expect(tests.fiche).toContain('{faits}')
    for (const key of ['local', 'ecrans', 'rejouer', 'jouer']) expect(tests[key], key).not.toContain('{faits}')
  })

  it('the report is a relative, ignored path, not the one of `rapport:`, the one the writer holds', () => {
    expect(tests.avancement).toBe(REPORT)
    expect(tests.avancement!.startsWith('/')).toBe(false)
    expect(tests.avancement).not.toBe(tests.rapport)
    expect(spawnSync('git', ['check-ignore', '-q', tests.avancement!], { cwd: here }).status).toBe(0)
    expect(head('scripts/avancement.mjs')).toContain(`export const AVANCEMENT = '${tests.avancement}'`)
  })

  it('lists both new scripts under `outillage:`', () => {
    expect(tests.outillage).toEqual(expect.arrayContaining(['scripts/avancement.mjs', 'scripts/avancement-vitest.mjs']))
  })
})
