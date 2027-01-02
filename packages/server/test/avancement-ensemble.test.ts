// Need (the feature's « Livre » message): the progress report is a JUnit report of the test files
// played, a red file is never green in it, and `resultats.xml` keeps the names it had.
//
// The scripts are read from HEAD with `git show` (the chain overlays those of origin/main on the
// tree it tests) and `jouer` is played for real in a small example repository, `npm` stubbed.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { cleanTmp, tmpDir } from './support/tmp.js'

const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (markup: string, options: { contentType: string }) => unknown
}
const here = fileURLToPath(new URL('../../../', import.meta.url))

function put(root: string, path: string, body: string, mode?: number): void {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), body)
  if (mode) chmodSync(join(root, path), mode)
}

async function jouer(files: Record<string, string>) {
  const root = join(await tmpDir('avancement-ensemble-'), 'repo')
  for (const s of ['avancement.mjs', 'avancement-vitest.mjs', 'jouer.sh', 'jouer-plan.mjs', 'suite-rapport.mjs'])
    put(root, `scripts/${s}`, execFileSync('git', ['show', `HEAD:scripts/${s}`], { cwd: here, encoding: 'utf8' }), 0o755)
  put(root, 'package.json', '{"type":"module"}')
  put(root, 'vitest.config.mjs', "export default { test: { include: ['packages/*/test/**/*.test.ts'] } }\n")
  put(root, 'bin-stubs/npm', '#!/bin/sh\nexit 0\n', 0o755)
  for (const [p, body] of Object.entries(files)) put(root, p, body)
  put(root, 'list.txt', Object.keys(files).map((f) => `${f}\n`).join(''))
  symlinkSync(join(here, 'node_modules'), join(root, 'node_modules'))
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${root}/bin-stubs:${process.env.PATH}` }
  // What the outer runner hands down would change the inner runs.
  for (const k of Object.keys(env)) if (k.startsWith('VITEST') || k === 'NODE_TEST_CONTEXT') delete env[k]
  const r = spawnSync('sh', ['scripts/jouer.sh', 'list.txt'], { cwd: root, env, encoding: 'utf8', timeout: 150_000 })
  return {
    status: r.status,
    report: readFileSync(join(root, 'resultats-avancement.xml'), 'utf8'),
    results: readFileSync(join(root, 'resultats.xml'), 'utf8'),
  }
}

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const cases = (xml: string) =>
  (xml.match(/<testcase\b(?:[^>"]|"[^"]*")*?(?:\/>|>[\s\S]*?<\/testcase>)/g) ?? []).map((c) => {
    const open = /^<testcase\b(?:[^>"]|"[^"]*")*>/.exec(c)![0]
    const attr = (n: string) => decode(new RegExp(`\\s${n}="([^"]*)"`).exec(open)?.[1] ?? '')
    const outcome = /<(failure|error)\b/.test(c) ? 'failed' : /<skipped\b/.test(c) ? 'skipped' : 'passed'
    return `${attr('classname')} | ${attr('name')} | ${outcome}`
  })

const V = "import { describe, it, expect, test } from 'vitest'\n"
const N = "import { describe, it, test } from 'node:test'\nimport assert from 'node:assert/strict'\n"

afterAll(cleanTmp)

describe('`jouer:` and the names of the tests', { timeout: 200_000 }, () => {
  let results: string[]
  beforeAll(async () => {
    const run = await jouer({
      'packages/s/test/names.test.ts': `${V}describe('a & <b> "c"', () => { it('x > y', () => {}); it.each([1, 2])('n %i', () => {}); it.todo('later'); test.fails('inverse', () => { expect(1).toBe(2) }) })\n`,
      'packages/s/test/empty.test.ts': `${V}`,
      'plugins/p/test/names.test.js': `${N}describe('a & <b> "c"', () => { describe('deep', () => { it('x > y', () => assert.equal(1, 1)) }); it('t', { todo: true }, () => {}); test('parent', async (t) => { await t.test('child', () => {}) }) })\nit('dup', () => {})\nit('dup', () => {})\nconsole.log('<testcase name="fake"/>')\n`,
      'plugins/p/test/dead.test.js': "import './absent.js'\n",
      'plugins/p/test/empty.test.js': '',
    })
    results = cases(run.results).filter((c) => !c.startsWith('etape |')).sort()
  }, 200_000)

  // The expected list is what the scripts of before the change (origin/main at 86c6242) gave for
  // these very files. Node doubles the escaping of a quote: that is the name the chain knows.
  it('keeps in resultats.xml the names and outcomes it had', () => {
    expect(results).toEqual(
      [
        'packages/s/test/empty.test.ts | packages/s/test/empty.test.ts | failed',
        'packages/s/test/names.test.ts | a & <b> "c" > inverse | passed',
        'packages/s/test/names.test.ts | a & <b> "c" > later | skipped',
        'packages/s/test/names.test.ts | a & <b> "c" > n 1 | passed',
        'packages/s/test/names.test.ts | a & <b> "c" > n 2 | passed',
        'packages/s/test/names.test.ts | a & <b> "c" > x > y | passed',
        'test | child | passed',
        'test | dup | passed',
        'test | dup | passed',
        'test | plugins/p/test/dead.test.js | failed',
        'test | plugins/p/test/empty.test.js | passed',
        'test | t | skipped',
        'test | x > y | passed',
      ].sort(),
    )
  })
})

// A red file is never green. Vitest turns the whole run red for an error no test catches and names
// the file it came from, while every one of that file's tests passes.
describe('a vitest file with an unhandled rejection', { timeout: 200_000 }, () => {
  it('is not green in the progress report', async () => {
    const file = 'packages/s/test/orphan.test.ts'
    const run = await jouer({
      [file]: `${V}it('fine', async () => { void Promise.reject(new Error('orphan')); await new Promise((ok) => setTimeout(ok, 50)) })\n`,
    })
    expect(run.status).not.toBe(0)
    // Green is a closed block without failure: no block, or a failing case in it.
    const blocks = [...run.report.matchAll(/<testsuite name="([^"]*)" time="[^"]*">\n([\s\S]*?)<\/testsuite>/g)]
      .filter((m) => m[1] === file)
      .map((m) => m[2]!)
    const green = blocks.length > 0 && blocks.every((block) => !/<(failure|error)\b/.test(block))
    expect(green, run.report).toBe(false)
  }, 180_000)
})

// The progress report is a JUnit report: XML forbids `]]>` in text outside a CDATA section, and one
// such sequence makes the whole file unreadable, every file's verdict with it.
describe('a failing `node --test` file whose message holds `]]>`', { timeout: 200_000 }, () => {
  it('leaves a progress report that is still XML', async () => {
    const run = await jouer({
      'plugins/p/test/cdata.test.js': `${N}it('no', () => assert.equal('<![CDATA[x]]>', 'y'))\n`,
    })
    expect(run.report).toContain('<failure')
    // The report has no root element: one is added for the parser, which throws on malformed XML.
    expect(() => new JSDOM(`<r>${run.report}</r>`, { contentType: 'application/xml' })).not.toThrow()
  }, 180_000)
})
