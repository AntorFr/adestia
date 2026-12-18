// Merges the step results and the vitest / node --test JUnit files of
// scripts/suite-attestee.sh into one resultats.xml. Usage: <dir> <out>.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [dir, out] = process.argv.slice(2)
const esc = (s) => String(s).replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const steps = readFileSync(join(dir, 'steps.tsv'), 'utf8').trim().split('\n').filter(Boolean).map((l) => l.split('\t'))
const cases = []
const tools = { vitest: 'vitest.xml', plugins: 'plugins.xml', 'web-navigateur': 'web-navigateur.xml', guards: 'guards.xml' }
const caseRe = /<testcase\b[^>]*?(?:\/>|>[\s\S]*?<\/testcase>)/g
const toolCases = (f) => {
  const p = join(dir, f)
  return existsSync(p) ? (readFileSync(p, 'utf8').match(caseRe) ?? []) : []
}
// A red tool step is written only when its report names no red test (AD-rapport-etapes-1):
// otherwise the red test cases carry the failure and the step would only duplicate it.
const namesRed = (name) => name in tools && toolCases(tools[name]).some((c) => /<failure|<error/.test(c))
for (const [name, st, secs] of steps) {
  if (st !== 'ok' && namesRed(name)) continue
  const log = existsSync(join(dir, `${name}.log`)) ? readFileSync(join(dir, `${name}.log`), 'utf8').slice(-4000) : ''
  cases.push(`<testcase classname="etape" name="${esc(name)}" time="${secs}">${st === 'ok' ? '' : `<failure message="step ${esc(name)} failed">${esc(log)}</failure>`}</testcase>`)
}
// Steps that never ran (install failed) are reported red, not absent.
for (const n of ['install', 'typecheck', 'lint', 'build', 'boot'])
  if (!steps.some(([s]) => s === n)) cases.push(`<testcase classname="etape" name="${n}"><failure message="step ${n} not run"/></testcase>`)

// Pull the <testcase> elements (with their children) out of each tool report.
for (const f of Object.values(tools)) cases.push(...toolCases(f))
const bad = cases.filter((c) => /<failure|<error/.test(c)).length
const skipped = cases.filter((c) => /<skipped/.test(c)).length
writeFileSync(out, `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>\n<testsuite name="adestia" tests="${cases.length}" failures="${bad}" skipped="${skipped}">\n${cases.join('\n')}\n</testsuite>\n</testsuites>\n`)
