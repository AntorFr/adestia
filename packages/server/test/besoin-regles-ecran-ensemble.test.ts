/**
 * Feature `adestia-bibliotheque-regles`, what the owner SEES (E-40, E-41), written from the need: a real instance per engine
 * (idle engine command, the built shell), a driven Chromium, a catalogue written here. The effects themselves (bytes,
 * 409, rename) are in `besoin-regles-ensemble.test.ts`; here each gesture waits for its route's answer, then reads the screen.
 *
 * Plan (screen -> case -> test):
 *   E-41 / E-40 claude-code   the plugin's rule is listed with « .claude/rules/securite.md », group « Règles · 1 »; after Importer, E-40 says the same
 *   E-40 copilot-cli          « .github/instructions/securite.instructions.md · applyTo écrit depuis paths »
 *   E-40 codex-cli            the rule muted « Codex n'a pas de règle ciblée », the skill's path under .agents/skills, « Partiel sur ce moteur »
 *   E-41 name taken           the notice, Importer disabled, « Renommer la vôtre… », sheet « Renommer votre règle securite », the success line, Importer enabled, import done
 *   E-40 captures             light/dark, desk/phone, written to $ADESTIA_SHOTS (outside the tree) to be looked at
 *
 * Needs the built shell (`npm run build`) and Playwright with Chromium; without them the file SKIPS and says why.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { type StartedInstance, start } from '../src/start.js'
import { gitRepo } from './support/git.js'
import { cleanTmp, tmpDir } from './support/tmp.js'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

const requireFrom = createRequire(import.meta.url)
function loadPlaywright(): any {
  for (const base of [undefined, '/usr/lib/node_modules', '/usr/local/lib/node_modules']) {
    try {
      return base === undefined ? requireFrom('playwright') : createRequire(`${base}/`)('playwright')
    } catch {
      /* next */
    }
  }
  return undefined
}
const playwright = loadPlaywright()
const shellBuilt = existsSync(new URL('../../web/dist-web/index.html', import.meta.url))
const canDrive = playwright !== undefined && shellBuilt
const SKIP_REASON = `${playwright === undefined ? 'no playwright ' : ''}${shellBuilt ? '' : 'no built web shell'}`
const shots = process.env['ADESTIA_SHOTS'] ?? join(tmpdir(), 'adestia-regles-shots')

const SECURITE = ['---', 'description: Sécurité des sources', 'paths: ["app/**/*.py", "tests/**/*.py"]', '---', '', 'Ne journalise jamais un jeton.', ''].join('\n')
const CATALOGUE: Record<string, string> = {
  '.claude-plugin/marketplace.json': JSON.stringify({
    name: 'cat-regles',
    plugins: [{ name: 'atelier-regles', source: './plugins/atelier-regles', description: 'Une règle et une skill' }],
  }),
  'plugins/atelier-regles/rules/securite.md': SECURITE,
  'plugins/atelier-regles/skills/lime/SKILL.md': '---\nname: lime\ndescription: Lime le code\n---\n\n# Lime\n\nLimer.\n',
  'rules/sobriete.md': '---\ndescription: Sobriété\npaths: "docs/**/*.md"\n---\n\nÉcris court.\n',
}
const OWNER = '---\ndescription: La mienne\n---\n\nMa règle à moi.\n'

let instance: StartedInstance | undefined
let browser: any
let workspace = ''
beforeAll(async () => {
  if (canDrive) browser = await playwright.chromium.launch({ args: ['--no-sandbox'] })
})
afterAll(async () => {
  await browser?.close()
})
afterEach(async () => {
  await instance?.close()
  instance = undefined
  await cleanTmp()
})

async function boot(driverId: string, ownerFiles: Record<string, string> = {}): Promise<string> {
  const root = await tmpDir('adestia-regles-ecran-')
  workspace = join(root, 'workspace')
  await mkdir(workspace, { recursive: true })
  for (const [path, text] of Object.entries(ownerFiles)) {
    await mkdir(dirname(join(workspace, path)), { recursive: true })
    await writeFile(join(workspace, path), text)
  }
  const repo = join(root, 'catalogue')
  await gitRepo(repo, CATALOGUE)
  const idle = join(root, 'idle.sh')
  await writeFile(idle, '#!/bin/sh\nexec sleep 3600\n', { mode: 0o755 })
  await writeFile(
    join(root, 'adestia.config.yaml'),
    `host: 127.0.0.1\nport: 0\ndataDir: ${join(root, 'data')}\nworkspace:\n  root: ${workspace}\ndriver:\n  id: ${driverId}\n  command: ${idle}\n`,
  )
  instance = await start({
    cwd: root,
    configPath: 'adestia.config.yaml',
    webRoot: fileURLToPath(new URL('../../web/dist-web/', import.meta.url)),
    log: () => undefined,
  })
  const declared = await fetch(new URL('/api/instruction-catalogues', instance.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo, ref: 'main', id: 'cat-regles' }),
  })
  expect(declared.status).toBe(201)
  return repo
}

async function visit(route: string, options: { width?: number; scheme?: 'light' | 'dark' } = {}) {
  const context = await browser.newContext({ viewport: { width: options.width ?? 1280, height: options.width && options.width < 500 ? 800 : 900 }, colorScheme: options.scheme ?? 'light', locale: 'fr-FR' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  await page.goto(`${instance!.url}#${route}`)
  await page.waitForSelector('.adestia-shell')
  if (options.width && options.width < 500) {
    // on a phone the shell opens on the chat: the canvas, where the settings live, is one tap away
    if ((await page.evaluate(() => (globalThis as any).document.querySelector('.adestia-shell')?.getAttribute('data-screen'))) !== 'canvas') {
      await page.evaluate(() => {
        const buttons = [...(globalThis as any).document.querySelectorAll('.adestia-chat__header .adestia-ib')] as any[]
        buttons[buttons.length - 1]?.click()
      })
    }
    await page.waitForFunction(() => (globalThis as any).document.querySelector('.adestia-shell')?.getAttribute('data-screen') === 'canvas')
  }
  return { context, page }
}
const shot = async (page: any, name: string) => {
  await mkdir(shots, { recursive: true })
  await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true })
}
const text = async (where: any) => ((await (typeof where.goto === 'function' ? where.locator('body') : where).innerText()) as string).replace(/\s+/g, ' ')
const putPlugin = (name = 'atelier-regles') =>
  fetch(new URL(`/api/library/components/cat-regles/plugin/${name}`, instance!.url), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })

async function openDetail(page: any, name: string) {
  await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
  const pick = page.getByRole('dialog')
  await pick.locator('.adestia-pick__open', { hasText: name }).first().click()
  return pick
}

describe.skipIf(!canDrive)(`E-40 and E-41 for rules${canDrive ? '' : ` (SKIPPED: ${SKIP_REASON})`}`, () => {
  it('claude-code: E-41 lists the rule as a member, E-40 gives its landing path after the import (captures light/dark, desk/phone)', async () => {
    // red if the sheet or the page shows no landing line for the rule, no « Règles · 1 » group, or the wrong path
    await boot('claude-code')
    const { context, page } = await visit('/settings/instructions')
    const pick = await openDetail(page, 'atelier-regles')
    await pick.getByText('Ce qu’il apporte').waitFor()
    await pick.getByText('Lecture du dépôt…').waitFor({ state: 'hidden' }) // the loading row ends once the detail is read
    const sheet = await text(pick)
    expect(sheet).toContain('Règles · 1')
    expect(sheet).toContain('securite')
    await shot(page, 'e41-claude-desk-light')
    const imported = page.waitForResponse((r: any) => r.url().includes('/api/library/components/') && r.request().method() === 'PUT')
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await imported).status()).toBe(201)
    await pick.getByText('Importé', { exact: true }).waitFor()
    await context.close()

    for (const [width, scheme] of [[1280, 'light'], [1280, 'dark'], [390, 'light'], [390, 'dark']] as const) {
      const view = await visit('/settings/components/cat-regles/plugin/atelier-regles', { width, scheme })
      await view.page.getByRole('heading', { name: 'atelier-regles', level: 1 }).waitFor()
      await view.page.getByText('.claude/rules/securite.md').waitFor()
      const body = await text(view.page)
      expect(body).toContain('Règles · 1')
      expect(body).toContain('.agents/skills/lime'.replace('.agents/skills', '.claude/skills'))
      expect(body).not.toContain('Codex n’a pas de règle ciblée')
      await shot(view.page, `e40-claude-${width > 500 ? 'desk' : 'phone'}-${scheme}`)
      await view.context.close()
    }
    expect(await readFile(join(workspace, '.claude/rules/securite.md'), 'utf8')).toContain('paths: ["app/**/*.py", "tests/**/*.py"]')
  })

  it('copilot-cli: E-40 says where the rule landed and that applyTo was written from paths', async () => {
    await boot('copilot-cli')
    expect((await putPlugin()).status).toBe(201)
    const { context, page } = await visit('/settings/components/cat-regles/plugin/atelier-regles')
    await page.getByText('.github/instructions/securite.instructions.md').waitFor()
    expect(await text(page)).toContain('applyTo écrit depuis paths')
    await shot(page, 'e40-copilot-desk-light')
    await context.close()
  })

  it('codex-cli: E-41 and E-40 say « Codex n’a pas de règle ciblée », the rest of the plugin is landed, nothing is written for the rule', async () => {
    // red if Codex shows a path for the rule, hides the reason, or drops the skill's landing
    await boot('codex-cli')
    const first = await visit('/settings/instructions')
    const pick = await openDetail(first.page, 'atelier-regles')
    await pick.getByText('Ce qu’il apporte').waitFor()
    expect(await text(pick)).toContain('Codex n’a pas de règle ciblée')
    await shot(first.page, 'e41-codex-desk-light')
    await first.context.close()
    expect((await putPlugin()).status).toBe(201)
    const { context, page } = await visit('/settings/components/cat-regles/plugin/atelier-regles')
    await page.getByText('Codex n’a pas de règle ciblée').waitFor()
    const body = await text(page)
    expect(body).toContain('.agents/skills/lime')
    expect(body).not.toContain('.claude/rules')
    expect(body).not.toContain('.github/instructions')
    expect(body).toContain('Partiel sur ce moteur')
    await shot(page, 'e40-codex-desk-light')
    await context.close()
    const dark = await visit('/settings/components/cat-regles/plugin/atelier-regles', { width: 390, scheme: 'dark' })
    await dark.page.getByText('Codex n’a pas de règle ciblée').waitFor()
    await shot(dark.page, 'e40-codex-phone-dark')
    await dark.context.close()
  })

  it('codex-cli: a lone rule says « Codex n’a pas de règle ciblée » on its E-41 row (docs: E-41 states of the tranche)', async () => {
    // red if a lone rule on Codex looks importable and landed on its row
    await boot('codex-cli')
    const { context, page } = await visit('/settings/instructions')
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const pick = page.getByRole('dialog')
    await pick.locator('.adestia-pick__open', { hasText: 'sobriete' }).first().waitFor()
    await shot(page, 'e41-codex-regle-seule-liste-desk-light')
    const body = await text(pick)
    expect(body).toContain('Règle')
    expect(body.match(/Codex n’a pas de règle ciblée/g)?.length ?? 0).toBe(1)
    await context.close()
  })

  it('codex-cli: a lone rule says « Codex n’a pas de règle ciblée » in its E-41 detail, and Importer stays enabled', async () => {
    // red if the detail hides the reason, or Importer is disabled
    await boot('codex-cli')
    const { context, page } = await visit('/settings/instructions')
    const pick = await openDetail(page, 'sobriete')
    await pick.getByRole('button', { name: 'Retour' }).waitFor()
    await shot(page, 'e41-codex-regle-seule-detail-desk-light')
    expect(await text(pick)).toContain('Codex n’a pas de règle ciblée')
    expect(await pick.getByRole('button', { name: 'Importer', exact: true }).isDisabled()).toBe(false)
    await context.close()
  })

  it('E-41 name taken: the notice, Importer disabled, « Renommer la vôtre… », the sheet, the success line, Importer enabled, the import made', async () => {
    // red if the owner's rule does not block on screen, the sheet is not « Renommer votre règle », or Importer stays disabled after the rename
    await boot('claude-code', { '.claude/rules/securite.md': OWNER })
    const { context, page } = await visit('/settings/instructions')
    const pick = await openDetail(page, 'atelier-regles')
    await pick.getByText(/Vous avez déjà une règle nommée securite/).waitFor()
    expect(await text(pick)).toContain('Deux règles ne peuvent pas porter le même nom : renommez la vôtre pour importer.')
    expect(await pick.getByRole('button', { name: 'Importer', exact: true }).isDisabled()).toBe(true)
    await shot(page, 'e41-regle-nom-pris-desk-light')
    await pick.getByRole('button', { name: 'Renommer la vôtre…' }).click()
    const sheet = page.getByRole('dialog', { name: 'Renommer votre règle securite' })
    await sheet.getByLabel('Nouveau nom').waitFor()
    await shot(page, 'e41-regle-feuille-desk-light')
    await sheet.getByLabel('Nouveau nom').fill('ma-securite')
    const renamed = page.waitForResponse((r: any) => r.url().includes('/rename') && r.request().method() === 'POST')
    await sheet.getByRole('button', { name: 'Renommer', exact: true }).click()
    expect((await renamed).status()).toBe(200)
    await pick.getByText('La vôtre s’appelle maintenant ma-securite.').waitFor()
    await page.waitForFunction(() => !((Array.from((globalThis as any).document.querySelectorAll('button')) as any[]).find((b) => b.textContent === 'Importer'))?.disabled)
    const imported = page.waitForResponse((r: any) => r.url().includes('/api/library/components/') && r.request().method() === 'PUT')
    await pick.getByRole('button', { name: 'Importer', exact: true }).click()
    expect((await imported).status()).toBe(201)
    await pick.getByText('Importé', { exact: true }).waitFor()
    expect(await readFile(join(workspace, '.claude/rules/ma-securite.md'), 'utf8')).toBe(OWNER)
    expect(await readFile(join(workspace, '.claude/rules/securite.md'), 'utf8')).toContain('Ne journalise jamais un jeton.')
    await context.close()
  })
  it('copilot-cli, narrow card: E-40 shows the landing path whole, wrapped only at its separators, copied as one string', async () => {
    // red if the path is cut inside a word (« securit / e.instructions.md »), copies with a stray character
    const PATH = '.github/instructions/securite.instructions.md'
    await boot('copilot-cli')
    expect((await putPlugin()).status).toBe(201)
    const { context, page } = await visit('/settings/components/cat-regles/plugin/atelier-regles', { width: 320 })
    await page.getByText('applyTo écrit depuis paths').waitFor()
    await shot(page, 'e40-copilot-narrow-light')
    const facts = await page.evaluate((path: string) => {
      const doc = (globalThis as any).document
      const win = globalThis as any
      // the element that holds the whole path: the smallest one whose text is exactly it
      const holder = [...doc.querySelectorAll('span, div, p, code, li')].filter((e: any) => e.textContent.replace(/\u200b/g, '') === path).pop() as any
      if (!holder) return { found: false, lines: [] as string[], copied: '', scroll: 0, viewport: 0, noteTopGap: 0 }
      const lines: string[] = []
      let lastTop = -1
      const walker = doc.createTreeWalker(holder, 4)
      let node: any
      while ((node = walker.nextNode())) {
        for (let i = 0; i < node.data.length; i++) {
          const range = doc.createRange()
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const rect = range.getClientRects()[0]
          if (!rect) continue
          if (lastTop < 0 || Math.abs(rect.top - lastTop) > 4) {
            lines.push('')
            lastTop = rect.top
          }
          lines[lines.length - 1] += node.data.charAt(i)
        }
      }
      const selection = win.getSelection()
      selection.selectAllChildren(holder)
      const copied = selection.toString()
      const note = [...doc.querySelectorAll('span')].find((e: any) => e.textContent.trim().endsWith('applyTo écrit depuis paths') && e.children.length === 0) as any
      return { found: true, lines, copied, scroll: doc.documentElement.scrollWidth, viewport: win.innerWidth, noteTopGap: note ? note.getBoundingClientRect().top - holder.getBoundingClientRect().bottom : 0 }
    }, PATH)
    expect(facts.found).toBe(true)
    expect(facts.lines.join('')).toBe(PATH)
    for (const line of facts.lines.slice(0, -1)) expect(line).toMatch(/[/.-]$/) // a break only after a separator
    expect(facts.copied).toBe(PATH) // selected as a block, it copies whole
    expect(facts.scroll).toBeLessThanOrEqual(facts.viewport) // no sideways scroll
    expect(await text(page)).toContain('applyTo écrit depuis paths')
    await context.close()
  })
})
