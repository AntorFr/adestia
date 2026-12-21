/**
 * Task `adestia-bibliotheque-agent-compagnons-ecran`, E-41 (the name taken, « Renommer le vôtre… », the rename sheet) and E-40 of
 * an agent (« Fichiers compagnons · N »), through a driven browser on the real server of the bench instance
 * (`--seed besoin-bibliotheque`) and the test catalogue packages/server/test/fixtures/library/agent-catalogue made a local git
 * repository. The owner's `guide` agent and the `CLAUDE.md` that names it are written through the instruction route, as the owner
 * would. Expectations are literals from the fiche; what the routes do is in packages/server/test/library-compagnons.test.ts.
 *
 * Plan (need -> case -> proof):
 *   E-41   the notice for `guide`, Renommer le vôtre…, the sheet quoting CLAUDE.md, Renommer to `mon-guide`, Importer active,
 *          the import made: the agent landed, the owner's file moved, CLAUDE.md untouched          -> `rename then import`
 *   E-41   outils-equipe imported, outils-autres brings the same skill in other bytes: the notice naming the holder, Ouvrir <détenteur> leads to its E-40, Importer inert -> `held elsewhere`
 *   E-40   « Fichiers compagnons · 7 » of `guide` unfolds to seven relative paths, one opens read-only -> `rename then import`
 *
 * Playwright and Chromium come from the environment. Needs `npm run build`. `BIBLIOTHEQUE_SHOTS=<dir>` writes captures, `BIBLIOTHEQUE_SIZE` (desk|phone) and `BIBLIOTHEQUE_THEME` (light|dark) choose the view.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, type Size, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(180_000) })

const SHOTS = process.env.BIBLIOTHEQUE_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server', 'test', 'fixtures', 'library', 'agent-catalogue')
const T = (ms: number) => patience(ms)
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

function catalogueRepo(): { dir: string; address: string } {
  const dir = mkdtempSync(join(tmpdir(), 'compagnons-'))
  const repo = join(dir, 'catalogue-test')
  cpSync(FIXTURE, repo, { recursive: true })
  const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.org' }
  for (const args of [['init', '-q', '-b', 'main'], ['add', '--force', '--', '.'], ['commit', '-q', '--no-gpg-sign', '-m', 'catalogue']]) {
    execFileSync('git', args, { cwd: repo, env })
  }
  return { dir, address: `file://${repo}` }
}
const visit = (browser: BrowserOf, base: string, route: string, size: Size = (process.env.BIBLIOTHEQUE_SIZE as Size | undefined) ?? 'desk', theme: 'light' | 'dark' = (process.env.BIBLIOTHEQUE_THEME as 'light' | 'dark' | undefined) ?? 'light') =>
  open(browser, base, { theme, size, locale: 'fr', route }) as Promise<{ context: any; page: any }>
const shot = async (page: any, name: string) => {
  // the pause only lets a slide or a fade finish before the picture; no assertion waits on it
  if (SHOTS) await page.waitForTimeout(700)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
/** On a phone the shell opens on the chat: the canvas, where the settings live, is one tap away. */
const onCanvas = async (page: any) => {
  if (process.env.BIBLIOTHEQUE_SIZE !== 'phone') return
  await page.waitForFunction(() => document.querySelector('.adestia-shell') !== null, undefined, { timeout: T(30_000) })
  if ((await page.evaluate(() => document.querySelector('.adestia-shell')?.getAttribute('data-screen'))) !== 'canvas') {
    await page.evaluate(() => {
      const buttons = [...document.querySelectorAll<HTMLElement>('.adestia-chat__header .adestia-ib')]
      buttons[buttons.length - 1]?.click()
    })
  }
  await page.waitForFunction(() => document.querySelector('.adestia-shell')?.getAttribute('data-screen') === 'canvas', undefined, { timeout: T(15_000) })
}
const json = { 'content-type': 'application/json' }
const put = (base: string, path: string, markdown: string) =>
  fetch(`${base}/api/instructions/${path}`, { method: 'PUT', headers: json, body: JSON.stringify({ markdown }) })
const read = async (base: string, path: string) => ((await (await fetch(`${base}/api/instructions/${path}`)).json()) as { markdown?: string }).markdown

const OWNER_GUIDE = '---\nname: guide\ndescription: Le mien.\n---\n\nMon guide a moi.\n'
const CLAUDE = '# Projet\n\nDemandez à guide de relire avant de rendre.\n'

describe.skipIf(!playwright || !existsSync(join(FIXTURE, 'agents', 'guide.agent.md')))('E-41 rename of the owner’s agent, then the import; E-40 companions (P-26, B-51)', () => {
  let browser: BrowserOf
  let instance: Instance | undefined
  let dir: string | undefined
  beforeAll(async () => {
    browser = await newBrowser()
  }, 120_000)
  afterAll(async () => {
    await browser?.close()
    await instance?.stop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  it('rename then import: the notice for guide, the sheet quoting CLAUDE.md, mon-guide, Importer active, the import made; E-40 lists 7 companions', async () => {
    // red if the notice has no Renommer le vôtre…, the sheet does not quote CLAUDE.md, Importer stays inert after the rename, the owner's file does not move, or E-40 lacks « Fichiers compagnons · 7 »
    const repo = catalogueRepo()
    dir = repo.dir
    instance = await launch('besoin-bibliotheque', '', 'fr')
    const base = instance.url
    expect((await put(base, '.claude/agents/guide.md', OWNER_GUIDE)).status).toBeLessThan(300)
    expect((await put(base, 'CLAUDE.md', CLAUDE)).status).toBeLessThan(300)
    const declared = await fetch(`${base}/api/instruction-catalogues`, { method: 'POST', headers: json, body: JSON.stringify({ repo: repo.address, ref: 'main' }) })
    expect(declared.status).toBeLessThan(300)

    const { context, page } = await visit(browser, base, '/settings/instructions')
    await onCanvas(page)
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const pick = page.getByRole('dialog')
    await pick.locator('.adestia-pick__name', { hasText: /^guide$/ }).first().waitFor({ timeout: T(30_000) })
    await pick.locator('.adestia-pick__open', { hasText: 'guide' }).first().click()

    // the notice, with Renommer le vôtre…, and Importer inert
    await pick.getByText(/Vous avez déjà un agent nommé guide/).waitFor({ timeout: T(10_000) })
    expect(await pick.getByRole('button', { name: 'Importer', exact: true }).isDisabled()).toBe(true)
    await shot(page, 'e41-nom-pris-agent')
    await pick.getByRole('button', { name: 'Renommer le vôtre…' }).click()

    // the sheet quotes the CLAUDE.md that names guide
    const sheet = page.getByRole('dialog', { name: 'Renommer votre agent guide' })
    await sheet.getByLabel('Nouveau nom').waitFor({ timeout: T(10_000) })
    await sheet.getByText(/CLAUDE\.md le nomme/).waitFor({ timeout: T(10_000) })
    expect(await sheet.innerText()).toContain('Demandez à guide de relire avant de rendre.')
    await shot(page, 'e41-feuille-renommer')
    await sheet.getByLabel('Nouveau nom').fill('mon-guide')
    const renamed = page.waitForResponse((r: any) => r.url().includes('/rename') && r.request().method() === 'POST')
    await sheet.getByRole('button', { name: 'Renommer', exact: true }).click()
    expect((await renamed).status()).toBe(200)

    // the sheet closes on the success sentence; Importer is active
    await pick.getByText('Le vôtre s’appelle maintenant mon-guide.').waitFor({ timeout: T(15_000) })
    await shot(page, 'e41-renomme')
    const importer = pick.getByRole('button', { name: 'Importer', exact: true })
    await page.waitForFunction(() => !(Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Importer') as HTMLButtonElement | undefined)?.disabled, undefined, { timeout: T(15_000) })
    const imported = page.waitForResponse((r: any) => r.url().includes('/api/library/components/') && r.request().method() === 'PUT')
    await importer.click()
    expect((await imported).status()).toBeLessThan(300)
    await pick.getByText('Importé', { exact: true }).waitFor({ timeout: T(30_000) })

    // on disk, by the routes: the owner's file moved with its name, CLAUDE.md untouched, the imported agent landed
    expect(await read(base, '.claude/agents/mon-guide.md')).toContain('name: mon-guide')
    expect(await read(base, 'CLAUDE.md')).toBe(CLAUDE)
    expect(await read(base, '.claude/agents/guide.md')).toContain('You guide the person through a review.')
    await pick.getByRole('button', { name: 'Fermer' }).first().click()

    // E-40 of guide: « Fichiers compagnons · 7 » unfolds
    await context.close()
    const deep = await visit(browser, base, '/settings/components/catalogue-test/agent/guide')
    const { page: e40 } = deep
    await onCanvas(e40)
    await e40.getByRole('heading', { name: 'guide', level: 1 }).waitFor({ timeout: T(15_000) })
    const summary = e40.getByText('Fichiers compagnons · 7')
    await summary.waitFor({ timeout: T(10_000) })
    expect(await e40.getByText('steps/01-lire.md').count()).toBe(0)
    await summary.click()
    await e40.getByText('steps/01-lire.md').waitFor({ timeout: T(10_000) })
    for (const p of ['docs/guide-complet.md', 'steps/01-lire.md', 'steps/02-analyser.md', 'steps/03-ecrire.md', 'steps/04-rendre.md', 'templates/rapport.md', 'tools/verifier.sh']) {
      expect(await e40.getByText(p, { exact: true }).count()).toBe(1)
    }
    await shot(e40, 'e40-compagnons')
    // a companion opens its read-only page with its text
    await e40.getByText('steps/01-lire.md', { exact: true }).click()
    await e40.waitForFunction(() => Array.from(document.querySelectorAll('textarea')).some((t) => (t as HTMLTextAreaElement).value.length > 0), undefined, { timeout: T(15_000) })
    await shot(e40, 'e40-page-compagnon')
    await deep.context.close()
  })

  it('held elsewhere: the notice names the holder, Importer is inert, Ouvrir <détenteur> leads to the holder’s E-40', async () => {
    // red if the sheet offers Importer on a component whose member another import holds in other bytes, or the link goes nowhere
    const repo = catalogueRepo()
    const second = await launch('besoin-bibliotheque', '', 'fr')
    try {
      const base = second.url
      const declared = await fetch(`${base}/api/instruction-catalogues`, { method: 'POST', headers: json, body: JSON.stringify({ repo: repo.address, ref: 'main' }) })
      expect(declared.status).toBeLessThan(300)
      const first = await fetch(`${base}/api/library/components/catalogue-test/plugin/outils-equipe`, { method: 'PUT', headers: json, body: '{}' })
      expect(first.status).toBeLessThan(300)
      const { context, page } = await visit(browser, base, '/settings/instructions')
      await onCanvas(page)
      await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
      const pick = page.getByRole('dialog')
      await pick.locator('.adestia-pick__name', { hasText: /^outils-autres$/ }).first().waitFor({ timeout: T(30_000) })
      await pick.locator('.adestia-pick__open', { hasText: 'outils-autres' }).first().click()
      await pick.getByText(/outils-equipe apporte déjà resumer, dans une autre version : retirez outils-equipe d’abord\./).waitFor({ timeout: T(10_000) })
      expect(await pick.getByRole('button', { name: 'Importer', exact: true }).isDisabled()).toBe(true)
      await shot(page, 'e41-membre-tenu-ailleurs')
      await pick.getByRole('link', { name: 'Ouvrir outils-equipe' }).click()
      await page.getByRole('heading', { name: 'outils-equipe', level: 1 }).waitFor({ timeout: T(15_000) })
      expect(page.url()).toContain('#/settings/components/catalogue-test/plugin/outils-equipe')
      expect((await (await fetch(`${base}/api/library`)).json() as any).imports.map((i: any) => i.name)).toEqual(['outils-equipe'])
      await context.close()
    } finally {
      await second.stop()
      rmSync(repo.dir, { recursive: true, force: true })
    }
  })
})
