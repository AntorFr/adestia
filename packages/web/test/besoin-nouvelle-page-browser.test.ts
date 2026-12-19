/**
 * `adestia-nouvelle-page` seen from its need (B-nouvelle-page-1; P-21 step 4b; E-38, E-36), through a driven
 * browser on the bench instance (`bench/launch.mjs`, scripted engine, no plugin, seed `besoin-creer-dossier`:
 * writable `projets` with the page `alpha`, writable root, read-only mount `lecture/ancien`).
 * Expectations are written by hand from docs/systemes/pages.md (B-nouvelle-page-1, P-21 4b) and docs/systemes/pages/ecrans.md,
 * never from the components.
 *
 * Plan (need -> case -> proof):
 *   nominal   in `projets`, + lists « New page » with « An empty page, with just a title. »; one card, a Title field,
 *             no Folder field; « Compte rendu » + Create writes `projets/compte-rendu.md` (title in the frontmatter,
 *             no type, empty body), lists it in the index, opens it in E-4 in editing          -> `creates_and_opens`
 *   nominal   the same in French (« Nouvelle page », « Une page vide, avec seulement un titre. »)  -> `french`
 *   bords     « Idées du jour » makes `idees-du-jour.md`; a title with no letter or digit leaves Create disabled
 *   échec     a title already used in the folder (« Alpha ») is refused under the field, the sheet stays, the page is unchanged
 *   exclusion the home's + does not list New page; a read-only folder draws no + and no New page;
 *             New folder stays beside it; the empty state of a writable folder offers New page as a button
 *   exclusion the page is made by the shell: no request reaches the agent (no POST outside /api/pages)
 *
 * Playwright and Chromium come from the environment. Without them the file is skipped. Needs `npm run build`.
 * `NOUVELLE_PAGE_SHOTS=<dir>` writes one capture per state.
 */
import { mkdirSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, type Size, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(90_000) })

const SHOTS = process.env.NOUVELLE_PAGE_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const WORDS = {
  en: { plus: 'New…', page: 'New page', line: 'An empty page, with just a title.', create: 'Create', folder: 'New folder', taken: 'already exists here' },
  fr: { plus: 'Nouveau…', page: 'Nouvelle page', line: 'Une page vide, avec seulement un titre.', create: 'Créer', folder: 'Nouveau dossier', taken: 'existe déjà' },
} as const
type Locale = keyof typeof WORDS
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

const T = (ms: number) => patience(ms)
const visit = (browser: BrowserOf, base: string, locale: Locale, route: string, size: Size = 'desk') =>
  open(browser, base, {
    theme: 'light',
    size,
    locale,
    route,
    before: async (page: any) => {
      page.indexAnswered = page.waitForResponse((r: any) => /\/api\/pages\/index(\?.*)?$/.test(r.url()), { timeout: patience(20_000) }).catch(() => null)
    },
  }) as Promise<{ context: any; page: any }>
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const plus = (page: any, locale: Locale) => page.getByRole('button', { name: WORDS[locale].plus, exact: true })
const pageEntry = (page: any, locale: Locale) => page.getByRole('button', { name: new RegExp(`^${WORDS[locale].page}`) })
async function screenUp(page: any) {
  expect(await page.indexAnswered, 'the pages index never answered').not.toBeNull()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))))
}
const markdown = async (base: string, path: string): Promise<string | null> => {
  const r = await fetch(`${base}/api/pages/${path}`)
  return r.status === 200 ? ((await r.json()) as { markdown: string }).markdown : null
}
const indexPaths = async (base: string): Promise<string[]> =>
  ((await (await fetch(`${base}/api/pages/index`)).json()) as { entries: { path: string }[] }).entries.map((e) => e.path)
async function openNewPage(page: any, locale: Locale) {
  await plus(page, locale).click({ timeout: T(10_000) })
  await pageEntry(page, locale).click({ timeout: T(10_000) })
  return page.getByRole('dialog')
}
async function submit(page: any, locale: Locale, title: string) {
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('textbox').fill(title)
  const answered = page.waitForResponse((r: any) => /\/api\/pages\/projets\//.test(r.url()) && r.request().method() === 'PUT', { timeout: T(20_000) })
  await sheet.getByRole('button', { name: WORDS[locale].create, exact: true }).click({ timeout: T(10_000) })
  return answered as Promise<{ status(): number }>
}

for (const locale of ['en', 'fr'] as const) {
  const w = WORDS[locale]
  describe.skipIf(!playwright)(`E-38, E-36: New page in a writable folder (${locale})`, () => {
    let instance: Instance
    let browser: BrowserOf
    const posts: string[] = []
    beforeAll(async () => {
      instance = await launch('besoin-creer-dossier', 'skippy', locale)
      browser = await newBrowser()
    }, 240_000)
    afterAll(async () => {
      await browser?.close()
      await instance?.stop()
    })

    for (const size of ['desk', 'phone'] as const) {
      it(`creates_and_opens: « Compte rendu » is written in projets, listed, and opened in editing (${size}) (B-nouvelle-page-1)`, async () => {
        // red if the folder offers no New page, the sheet shows a Folder field, or the page is not written/opened
        const title = size === 'desk' ? 'Compte rendu' : 'Bilan phone'
        const slug = size === 'desk' ? 'compte-rendu' : 'bilan-phone'
        const { context, page } = await visit(browser, instance.url, locale, '/section/projets', size)
        page.on('request', (r: any) => {
          if (r.method() === 'POST') posts.push(r.url())
        })
        await screenUp(page)
        await plus(page, locale).click({ timeout: T(10_000) })
        await page.getByText(w.line, { exact: true }).waitFor({ timeout: T(10_000) })
        await shot(page, `liste-${locale}-${size}`)
        await pageEntry(page, locale).click()
        const sheet = page.getByRole('dialog')
        await sheet.getByRole('textbox').waitFor({ timeout: T(10_000) })
        expect(await sheet.getByRole('radio').count()).toBe(1)
        expect(await sheet.getByRole('radio', { name: new RegExp(w.page) }).count()).toBe(1)
        expect(await sheet.getByText(w.line, { exact: true }).count()).toBe(1)
        expect(await sheet.locator('select').count()).toBe(0)
        expect(await sheet.locator('img').count()).toBe(0)
        await shot(page, `feuille-${locale}-${size}`)
        const answer = await submit(page, locale, title)
        expect(answer.status()).toBeLessThan(300)
        await page.waitForURL(new RegExp(`#/page/projets/${slug}`), { timeout: T(15_000) })
        await page.getByText(title, { exact: false }).first().waitFor({ timeout: T(20_000) })
        // E-4 opens already in editing (docs/systemes/pages/ecrans.md E-36): no click on Edit, the editor is live, Done and Add block are there
        await page.locator('.ProseMirror[contenteditable="true"]').first().waitFor({ timeout: T(20_000) })
        await page.getByRole('button', { name: locale === 'en' ? 'Done' : 'Terminé', exact: true }).waitFor({ timeout: T(20_000) })
        await page.getByRole('button', { name: locale === 'en' ? 'Add block' : 'Ajouter un bloc' }).first().waitFor({ timeout: T(20_000) })
        await shot(page, `ouverte-${locale}-${size}`)
        const text = (await markdown(instance.url, `projets/${slug}.md`)) ?? ''
        expect(text).toMatch(new RegExp(`^---\\ntitle: ${title}\\n---\\n`))
        expect(text).not.toMatch(/^type:/m)
        expect(text.replace(/^---\n[\s\S]*?\n---\n?/, '').trim()).toBe('')
        expect(await indexPaths(instance.url)).toContain(`projets/${slug}.md`)
        expect(posts).toEqual([])
        await context.close()
      })
    }

    it('bords: « Idées du jour » makes idees-du-jour.md; a title with no letter or digit leaves Create disabled', async () => {
      // red if the file name is not the slug of the title, or Create is available on an empty slug
      const { context, page } = await visit(browser, instance.url, locale, '/section/projets')
      await screenUp(page)
      const sheet = await openNewPage(page, locale)
      await sheet.getByRole('textbox').fill('!!! ???')
      expect(await sheet.getByRole('button', { name: w.create, exact: true }).isDisabled()).toBe(true)
      await shot(page, `titre-vide-${locale}`)
      const answer = await submit(page, locale, 'Idées du jour')
      expect(answer.status()).toBeLessThan(300)
      await page.waitForURL(/#\/page\/projets\/idees-du-jour/, { timeout: T(15_000) })
      expect(await indexPaths(instance.url)).toContain('projets/idees-du-jour.md')
      await context.close()
    })

    it('echec: a title already used in the folder is refused under the field, the sheet stays, nothing is written', async () => {
      // red if the page is overwritten, the sheet closes, or the refusal is not shown
      const before = await markdown(instance.url, 'projets/alpha.md')
      expect(before).toContain('Texte.')
      const { context, page } = await visit(browser, instance.url, locale, '/section/projets')
      await screenUp(page)
      await openNewPage(page, locale)
      await page.getByRole('dialog').getByRole('textbox').fill('Alpha')
      await page.getByRole('dialog').getByRole('button', { name: w.create, exact: true }).click({ timeout: T(10_000) })
      await page.getByText(w.taken, { exact: false }).waitFor({ timeout: T(10_000) })
      expect(await page.getByRole('dialog').count()).toBe(1)
      expect(await page.evaluate(() => location.hash)).toBe('#/section/projets')
      expect(await markdown(instance.url, 'projets/alpha.md')).toBe(before)
      await shot(page, `titre-pris-${locale}`)
      await context.close()
    })

    it('exclusion: the + of the home lists New folder and not New page', async () => {
      // red if New page is offered on the home
      const { context, page } = await visit(browser, instance.url, locale, '/')
      await screenUp(page)
      await plus(page, locale).waitFor({ timeout: T(10_000) })
      await plus(page, locale).click()
      await page.getByRole('button', { name: new RegExp(`^${w.folder}`) }).waitFor({ timeout: T(10_000) })
      expect(await pageEntry(page, locale).count()).toBe(0)
      expect(await page.getByText(w.line, { exact: true }).count()).toBe(0)
      await shot(page, `accueil-${locale}`)
      await context.close()
    })

    it('exclusion: a read-only folder offers no + and no New page', async () => {
      // red if New page is drawn where the folder cannot be written
      const { context, page } = await visit(browser, instance.url, locale, '/section/lecture/ancien')
      await page.getByText('Vieille page', { exact: false }).first().waitFor({ timeout: T(20_000) })
      expect(await plus(page, locale).count()).toBe(0)
      expect(await pageEntry(page, locale).count()).toBe(0)
      await context.close()
    })

    it('the empty state of a writable folder offers New page as a button, and it creates the page', async () => {
      // red if the buttons of an empty folder leave New page out
      const made = await fetch(`${instance.url}/api/folders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: 'vide' }) })
      expect(made.status).toBe(201)
      const { context, page } = await visit(browser, instance.url, locale, '/section/vide')
      await screenUp(page)
      await pageEntry(page, locale).first().waitFor({ timeout: T(15_000) })
      await shot(page, `dossier-vide-${locale}`)
      await pageEntry(page, locale).first().click()
      const sheet = page.getByRole('dialog')
      await sheet.getByRole('textbox').fill('Premiere')
      const answered = page.waitForResponse((r: any) => /\/api\/pages\/vide\//.test(r.url()) && r.request().method() === 'PUT', { timeout: T(20_000) })
      await sheet.getByRole('button', { name: w.create, exact: true }).click()
      expect((await answered).status()).toBeLessThan(300)
      await page.waitForURL(/#\/page\/vide\/premiere/, { timeout: T(15_000) })
      expect(await indexPaths(instance.url)).toContain('vide/premiere.md')
      await context.close()
    })
  })
}
