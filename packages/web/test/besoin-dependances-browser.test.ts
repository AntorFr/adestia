/**
 * Feature `adestia-bibliotheque-dependances` seen from its need (B-44, B-45, B-53; P-25 steps 2-4, P-28), in a driven
 * browser on the bench instance, over the catalogues deps-equipe / deps-commun / deps-ailleurs as local git repositories.
 * Expected texts come from docs/systemes/instance/bibliotheque-ecrans.md and bibliotheque-parcours.md, written out.
 * Screens: E-41 (import sheet, the tree, the entry of another repository), E-11 (« N dépendances »), E-40 (foot, removal
 * sheet), E-42 (prefilled). Needs `npm run build` and Playwright; without them the file is skipped.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, type Size, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(240_000) })

const SHOTS = process.env.BIBLIOTHEQUE_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const FIX = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server', 'test', 'fixtures', 'library')
const T = (ms: number) => patience(ms)
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.org' }
function repoOf(dir: string, id: string): string {
  const repo = join(dir, id)
  cpSync(join(FIX, id), repo, { recursive: true })
  for (const args of [['init', '-q', '-b', 'main'], ['add', '--force', '--', '.'], ['commit', '-q', '--no-gpg-sign', '-m', 'one']]) execFileSync('git', args, { cwd: repo, env })
  return repo
}
const call = (base: string, method: string, path: string, body?: unknown) =>
  fetch(`${base}${path}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const imports = async (base: string) => ((await (await call(base, 'GET', '/api/library')).json()) as any).imports as any[]
const visit = (browser: BrowserOf, base: string, route: string, size: Size = 'desk', theme: 'light' | 'dark' = 'light') =>
  open(browser, base, { theme, size, locale: 'fr', route, shell: false }) as Promise<{ context: any; page: any }>
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

describe.skipIf(!playwright || !existsSync(join(FIX, 'deps-equipe')))('dependencies on screen (E-41, E-11, E-40, E-42; P-25, P-28)', () => {
  let browser: BrowserOf
  const instances: Instance[] = []
  const dirs: string[] = []
  beforeAll(async () => {
    browser = await newBrowser()
  }, 120_000)
  afterAll(async () => {
    await browser?.close()
    for (const i of instances) await i.stop()
    for (const d of dirs) rmSync(d, { recursive: true, force: true })
  })

  async function fresh(ids: string[]): Promise<Instance> {
    const dir = mkdtempSync(join(tmpdir(), 'besoin-deps-'))
    dirs.push(dir)
    const inst = await launch('besoin-bibliotheque', '', 'fr')
    instances.push(inst)
    for (const id of ids) expect((await call(inst.url, 'POST', '/api/instruction-catalogues', { repo: repoOf(dir, id), ref: 'main', id })).status).toBe(201)
    return inst
  }

  it('E-41 shows the tree before Importer, the import says « avec 3 dépendances », E-11 folds « 4 dépendances » with « 1 conflit » (desk light, then phone dark)', async () => {
    // red if the tree is missing from the detail, the status line, or the Disclosure row of E-11
    const inst = await fresh(['deps-equipe', 'deps-commun'])
    for (const [size, theme] of [['desk', 'light'], ['phone', 'dark']] as const) {
      if (size === 'phone') {
        for (const i of await imports(inst.url)) await call(inst.url, 'DELETE', `/api/library/components/${i.catalogue}/${i.kind}/${i.name}`)
      }
      const { context, page } = await visit(browser, inst.url, '/settings/instructions', size, theme)
      await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
      await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
      const sheet = page.getByRole('dialog')
      await sheet.locator('.adestia-pick__name', { hasText: /^revue$/ }).first().waitFor({ timeout: T(30_000) })
      await sheet.locator('.adestia-pick__name', { hasText: /^revue$/ }).first().click()
      await sheet.getByText('Ses dépendances').first().waitFor({ timeout: T(30_000) })
      const detail = await sheet.innerText()
      expect(detail).toContain('conventions-git')
      expect(detail).toContain('resumer-diff')
      expect(detail).toContain('fantome')
      expect(detail).toContain('version ^1.2')
      expect(await sheet.getByText('Arrive', { exact: true }).count()).toBe(3)
      expect(await sheet.getByText('Introuvable', { exact: true }).count()).toBe(1)
      expect(detail).toContain('Dans aucun de vos catalogues.')
      expect(detail).toMatch(/introuvable dans vos catalogues\. L.import se fait sans\./)
      expect(await imports(inst.url)).toEqual([]) // nothing landed before Importer
      await shot(page, `e41-arbre-${size}-${theme}`)
      await sheet.getByRole('button', { name: 'Importer', exact: true }).last().click()
      await sheet.getByText('Importé, avec 3 dépendances.').waitFor({ timeout: T(60_000) })
      expect((await imports(inst.url)).map((i) => `${i.name}:${i.mark}`).sort()).toEqual(['conventions-git:auto', 'ma-skill:auto', 'resumer-diff:auto', 'revue:requested'])
      await sheet.getByRole('button', { name: 'Fermer' }).first().click()

      const toggle = page.getByRole('button', { name: /4 dépendances/ }).first()
      await toggle.waitFor({ timeout: T(30_000) })
      expect(await page.getByText('1 conflit', { exact: true }).count()).toBe(1)
      await toggle.click()
      await page.getByText('Dans aucun de vos catalogues.').first().waitFor({ timeout: T(15_000) })
      // the auto imports are listed under revue, not as rows of their own
      expect(await page.locator('.adestia-filecard--imported').count()).toBe(1)
      await shot(page, `e11-arbre-${size}-${theme}`)
      await context.close()
    }
  })

  it('E-40: a dependency cannot be removed while its parent is there; the parent\'s sheet has three answers; « garder » leaves the dependencies as imports of their own', async () => {
    // red if Retirer stays enabled on a dependency, if the sheet misses a button, or if « garder » removes them
    const inst = await fresh(['deps-equipe', 'deps-commun'])
    expect((await call(inst.url, 'PUT', '/api/library/components/deps-equipe/plugin/revue')).status).toBe(201)
    const { context, page } = await visit(browser, inst.url, '/settings/components/deps-commun/plugin/conventions-git')
    await page.getByRole('heading', { name: 'conventions-git', level: 1 }).waitFor({ timeout: T(30_000) })
    await page.getByText(/avec revue, qui s.en sert/).first().waitFor({ timeout: T(15_000) })
    expect(await page.getByRole('button', { name: /^Retirer/ }).first().isDisabled()).toBe(true)
    await shot(page, 'e40-dependance')
    expect((await call(inst.url, 'DELETE', '/api/library/components/deps-commun/plugin/conventions-git')).status).toBe(409)

    await page.goto(`${inst.url}/#/settings/components/deps-equipe/plugin/revue`)
    await page.getByRole('heading', { name: 'revue', level: 1 }).waitFor({ timeout: T(30_000) })
    await page.getByRole('button', { name: /^Retirer/ }).first().click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Retirer revue ?').waitFor({ timeout: T(15_000) })
    expect(await sheet.getByText('Part avec lui', { exact: true }).count()).toBe(3)
    for (const name of ['Annuler', 'Retirer revue, garder ses dépendances', 'Retirer avec ses 3 dépendances']) {
      expect(await sheet.getByRole('button', { name }).count(), name).toBe(1)
    }
    await shot(page, 'e40-feuille')
    await sheet.getByRole('button', { name: 'Annuler' }).click()
    expect((await imports(inst.url)).length).toBe(4) // Annuler removes nothing

    await page.getByRole('button', { name: /^Retirer/ }).first().click()
    await sheet.getByText('Retirer revue ?').waitFor({ timeout: T(15_000) })
    await sheet.getByRole('button', { name: 'Retirer revue, garder ses dépendances' }).click()
    await page.getByText('Ce composant n’est plus importé.').first().waitFor({ timeout: T(30_000) })
    expect((await imports(inst.url)).map((i) => `${i.name}:${i.mark}`).sort()).toEqual(['conventions-git:requested', 'ma-skill:requested', 'resumer-diff:requested'])
    await context.close()
  })

  it('E-40: « Retirer avec ses 3 dépendances » leaves nothing behind', async () => {
    // red if the button removes only the parent, or leaves an auto nobody reaches
    const inst = await fresh(['deps-equipe', 'deps-commun'])
    expect((await call(inst.url, 'PUT', '/api/library/components/deps-equipe/plugin/revue')).status).toBe(201)
    const { context, page } = await visit(browser, inst.url, '/settings/components/deps-equipe/plugin/revue')
    await page.getByRole('heading', { name: 'revue', level: 1 }).waitFor({ timeout: T(30_000) })
    await page.getByRole('button', { name: /^Retirer/ }).first().click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: 'Retirer avec ses 3 dépendances' }).click()
    await page.getByText('Ce composant n’est plus importé.').first().waitFor({ timeout: T(30_000) })
    expect(await imports(inst.url)).toEqual([])
    await context.close()
  })

  it('E-41 entry of another repository: greyed « Dans un autre dépôt », Ajouter ce dépôt comme catalogue opens E-42 prefilled (B-53)', async () => {
    // red if the entry is listed as importable, or E-42 opens empty
    const inst = await fresh(['deps-ailleurs'])
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText(/Dans un autre dépôt/).first().waitFor({ timeout: T(30_000) })
    const row = sheet.locator('.adestia-pick', { hasText: 'outils-revue' })
    expect(await row.getByRole('button', { name: 'Importer', exact: true }).count()).toBe(0)
    await shot(page, 'e41-ailleurs')
    await row.getByRole('button', { name: 'Ajouter ce dépôt comme catalogue' }).click()
    const e42 = page.getByRole('dialog')
    const address = e42.getByLabel('Adresse du dépôt')
    await address.waitFor({ timeout: T(15_000) })
    expect(await address.inputValue()).toContain('equipe/outils-revue')
    expect(await e42.getByLabel('Branche').inputValue()).toBe('v2')
    await shot(page, 'e42-prerempli')
    await e42.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await expect.poll(async () => JSON.stringify(await (await call(inst.url, 'GET', '/api/instruction-catalogues')).json()), { timeout: T(20_000) }).toContain('outils-revue')
    await context.close()
  })
})
