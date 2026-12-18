/**
 * Task `adestia-bibliotheque-plugin-ecrans`, seen from its criterion only (P-25 steps 1, 2, 4; P-9; B-50; E-9, E-11, E-37, E-40,
 * E-41, E-42), through a driven browser on the bench instance (`--seed besoin-bibliotheque`: nothing declared, nothing imported)
 * and the test catalogue (packages/server/test/fixtures/library/plugin-catalogue, made a local git repository). Expectations are
 * literals from the fiche and docs/ecrans.md « The library », never read back from the components. What the routes do is in
 * packages/server/test/library-routes.test.ts; here the nominal of each gesture and what the user sees.
 *
 * Plan (need -> case -> proof):
 *   P-25 1-2,4 from E-11: Gérer les catalogues… adds the catalogue, its row says « Mises à jour signalées, installées quand vous voulez »;
 *              Importer opens E-41 where revue-code is listed once; importing it puts its row under Importés with À jour;
 *              its E-40 page lists 20 skills and its agent; Retirer then the sheet remove it, the page says « Ce composant n'est plus importé. »
 *                                                                                      -> `the whole journey`
 *   E-12      no trace of the pop-in on E-11                                           -> `the whole journey`
 *   E-9/E-37  the Instructions tile counts the imported component; E-37 carries the line to Instructions -> `the whole journey`
 *   E-41      exclusion: a name held by a file of the owner's: the notice, Importer disabled, nothing landed -> `a name taken`
 *
 * Playwright and Chromium come from the environment. Needs `npm run build`. `BIBLIOTHEQUE_SHOTS=<dir>` writes captures.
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
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server', 'test', 'fixtures', 'library', 'plugin-catalogue')
const T = (ms: number) => patience(ms)
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

/** The test catalogue as a local git repository: `file://…`. */
function catalogueRepo(): { dir: string; address: string } {
  const dir = mkdtempSync(join(tmpdir(), 'bibliotheque-'))
  const repo = join(dir, 'catalogue-test')
  cpSync(FIXTURE, repo, { recursive: true })
  const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.org' }
  for (const args of [['init', '-q', '-b', 'main'], ['add', '--force', '--', '.'], ['commit', '-q', '--no-gpg-sign', '-m', 'catalogue']]) {
    execFileSync('git', args, { cwd: repo, env })
  }
  return { dir, address: `file://${repo}` }
}

async function boot(env: Record<string, string>, locale: 'en' | 'fr'): Promise<Instance> {
  const before = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]))
  Object.assign(process.env, env)
  try {
    return await launch('besoin-bibliotheque', '', locale)
  } finally {
    for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
}
const visit = (browser: BrowserOf, base: string, route: string, size: Size = 'desk', theme: 'light' | 'dark' = 'light') =>
  open(browser, base, { theme, size, locale: 'fr', route, shell: false }) as Promise<{ context: any; page: any }>
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const api = async (base: string, path: string) => (await fetch(`${base}${path}`)).json() as Promise<any>

describe.skipIf(!playwright || !existsSync(join(FIXTURE, 'CLAUDE.md')))('the library from E-11: catalogue, import, page, removal (P-25, E-11, E-40, E-41, E-42)', () => {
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

  it('the whole journey: add the catalogue, import revue-code, see it, its page lists 20 skills and the agent, remove it', async () => {
    // red if any step of the journey is missing: the menu, E-42's row line, E-41's single revue-code, the pill, E-40's members, the removal sheet, the gone state, or if the pop-in E-12 is still drawn
    const repo = catalogueRepo()
    dirs.push(repo.dir)
    const inst = await boot({}, 'fr')
    instances.push(inst)
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('heading', { name: 'Importés' }).waitFor({ timeout: T(30_000) })
    expect(await page.getByText('Aucun composant importé.').count()).toBe(1)
    await shot(page, 'e11-vide')

    // E-12 is gone: no « Catalogues » button on E-11 and no pop-in list
    expect(await page.getByRole('button', { name: /^Catalogues?$/ }).count()).toBe(0)
    expect(await page.locator('.adestia-catalogues__list').count()).toBe(0)

    // E-42 from the ⋯ menu
    await page.getByRole('button', { name: 'Plus' }).click()
    await page.getByRole('menuitem', { name: 'Gérer les catalogues…' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByText('Aucun catalogue déclaré.').waitFor({ timeout: T(10_000) })
    await sheet.getByLabel('Adresse du dépôt').fill(repo.address)
    expect(await sheet.getByRole('switch').isChecked()).toBe(false) // « Installer les mises à jour d'office » is off
    await shot(page, 'e42-ajout')
    await sheet.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await sheet.getByText('Mises à jour signalées, installées quand vous voulez').waitFor({ timeout: T(15_000) })
    await shot(page, 'e42-rangee')
    await sheet.getByRole('button', { name: 'Fermer' }).first().click()

    // E-41: revue-code once, imported
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const pick = page.getByRole('dialog')
    await pick.locator('.adestia-pick__name', { hasText: 'revue-code' }).first().waitFor({ timeout: T(30_000) })
    expect(await pick.locator('.adestia-pick__name', { hasText: /^revue-code$/ }).count()).toBe(1)
    await shot(page, 'e41-liste')
    const row = pick.locator('.adestia-pick', { has: page.locator('.adestia-pick__name', { hasText: /^revue-code$/ }) })
    await row.getByRole('button', { name: 'Importer', exact: true }).click()
    await row.getByText('Importé', { exact: true }).waitFor({ timeout: T(30_000) })
    await shot(page, 'e41-importe')
    await pick.getByRole('button', { name: 'Fermer' }).first().click()

    // E-11: the row under Importés, with À jour
    const card = page.locator('.adestia-filecard--imported', { hasText: 'revue-code' })
    await card.waitFor({ timeout: T(15_000) })
    expect(await card.count()).toBe(1)
    expect(await card.innerText()).toContain('À jour')
    expect(await card.innerText()).toContain('1 agent · 20 skills')
    await shot(page, 'e11-importe')

    // E-40: 20 skills and the agent
    await card.click()
    await page.getByRole('heading', { name: 'revue-code', level: 1 }).waitFor({ timeout: T(15_000) })
    expect(page.url()).toContain('#/settings/components/catalogue-test/plugin/revue-code')
    await page.getByRole('heading', { name: 'Skills · 20' }).waitFor({ timeout: T(10_000) })
    expect(await page.locator('.adestia-members__group', { hasText: 'Skills · 20' }).locator('.adestia-filecard__name').count()).toBe(20)
    expect(await page.locator('.adestia-members__group', { hasText: 'Agents · 1' }).locator('.adestia-filecard__name').allInnerTexts()).toEqual(['relecteur'])
    await shot(page, 'e40-page')

    // E-9 and E-37, from the screens themselves
    await page.goto(`${inst.url}/#/settings`)
    await page.getByText('1 composant importé').first().waitFor({ timeout: T(15_000) })
    await page.goto(`${inst.url}/#/settings/plugins`)
    await page.getByText('Les plugins importés d’un catalogue sont dans Instructions').first().waitFor({ timeout: T(15_000) })
    const link = page.getByRole('link', { name: /Instructions/ }).first()
    expect(await link.getAttribute('href')).toMatch(/#\/settings\/instructions$/)

    // Retirer
    await page.goto(`${inst.url}/#/settings/components/catalogue-test/plugin/revue-code`)
    await page.getByRole('button', { name: /^Retirer/ }).first().click()
    const ask = page.getByRole('dialog')
    await ask.getByText('L’agent perd 1 agent · 20 skills.').waitFor({ timeout: T(10_000) })
    await shot(page, 'e40-retrait')
    await ask.getByRole('button', { name: 'Retirer', exact: true }).click()
    await page.getByText('Ce composant n’est plus importé.').first().waitFor({ timeout: T(20_000) })
    await shot(page, 'e40-parti')
    expect((await api(inst.url, '/api/library')).imports).toEqual([])
    await context.close()
  })

  it('a name taken by a file of the owner: the notice, Importer disabled, nothing landed (exclusion)', async () => {
    // red if the sheet offers Importer on a plugin whose member name is the owner's
    const repo = catalogueRepo()
    dirs.push(repo.dir)
    const inst = await boot({ BESOIN_PRIS: '1' }, 'fr')
    instances.push(inst)
    const declared = await fetch(`${inst.url}/api/instruction-catalogues`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: repo.address, ref: 'main' }) })
    expect(declared.status).toBeLessThan(300)
    const { context, page } = await visit(browser, inst.url, '/settings/instructions')
    await page.getByRole('button', { name: 'Importer', exact: true }).first().click()
    const pick = page.getByRole('dialog')
    await pick.locator('.adestia-pick__name', { hasText: /^revue-code$/ }).first().waitFor({ timeout: T(30_000) })
    await pick.locator('.adestia-pick__open', { hasText: 'revue-code' }).first().click()
    await pick.getByText(/Vous avez déjà une skill nommée revue-03/).waitFor({ timeout: T(10_000) })
    expect(await pick.getByText(/Deux skills ne peuvent pas porter le même nom : renommez le vôtre pour importer\./).count()).toBe(1)
    expect(await pick.getByRole('button', { name: 'Importer', exact: true }).isDisabled()).toBe(true)
    await shot(page, 'e41-nom-pris')
    expect((await api(inst.url, '/api/library')).imports).toEqual([])
    await context.close()
  })
})
