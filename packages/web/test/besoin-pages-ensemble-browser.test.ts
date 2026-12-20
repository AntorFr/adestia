/**
 * The pages tranche, second pass from its need (adestia-correctifs-pages: B-13, B-16; P-4 to P-6, P-12 for
 * CRLF; E-3, E-4, E-6, E-23): the cases `besoin-pages-browser.test.ts` leaves out — the diagnostic of a
 * refused save, the sentence of a block that needs content, the trail of a page two folders down and of a
 * root page being edited, E-6 with its anchor high on the page, the editor's fields on a CRLF page, and the
 * planif notes' `at:`, `enabled:` and `until:` in CRLF. Browser on `bench/launch.mjs --seed besoin-pages-ensemble`
 * (scripted engine). Every expected word is written by hand from docs/systemes/pages.md and docs/systemes/pages/ecrans.md.
 *
 * Playwright and Chromium come from the environment. Without them the file is skipped. Needs `npm run build`.
 * `PAGES_SHOTS=<dir>` writes one capture per state.
 */

import { mkdirSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type Size, type Theme, type Instance, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

const SHOTS = process.env.PAGES_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const SKINS = ['skippy', 'alfred', 'nestor', 'dobby']
const LOCALES = ['en', 'fr'] as const
const THEMES: Theme[] = ['light', 'dark']
const SIZES: Size[] = ['desk', 'phone']

const WORDS = {
  en: { home: 'Home', edit: 'Edit', block: 'Block settings', done: 'Done' },
  fr: { home: 'Accueil', edit: 'Modifier', block: 'Réglages du bloc', done: 'Terminé' },
} as const
/** docs/systemes/pages/ecrans.md, « E-5 and E-6 »: `Not saved: …` / `Non enregistré : …`, and the example sentences of `content`'s validation. */
const NEEDS_CONTENT = {
  en: { saved: 'Not saved: Block ":::callout" needs content.', sentence: 'Block ":::callout" needs content.' },
  fr: { saved: 'Non enregistré : Le bloc « :::callout » a besoin de contenu.', sentence: 'Le bloc « :::callout » a besoin de contenu.' },
} as const

type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

const visit = async (browser: BrowserOf, base: string, locale: string, theme: Theme, size: Size, route: string) =>
  (await open(browser, base, {
    theme,
    size,
    locale,
    route,
    before: async (page: any) => {
      page.indexAnswered = page.waitForResponse((r: any) => /\/api\/pages\/index(\?.*)?$/.test(r.url()), { timeout: patience(20_000) }).catch(() => null)
    },
  })) as { context: any; page: any }
async function indexLoaded(page: any) {
  expect(await page.indexAnswered, 'the pages index never answered').not.toBeNull()
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))))
}
const shot = async (page: any, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const lines = async (page: any, selector: string): Promise<string[]> =>
  ((await page.evaluate((s: string) => (document.querySelector(s) as HTMLElement | null)?.innerText ?? '', selector)) as string)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
const crumbs = async (page: any): Promise<string[]> => (await lines(page, 'nav.adestia-crumbs')).filter((l) => l !== '/')

interface Box {
  top: number
  bottom: number
  left: number
  right: number
}

describe.skipIf(!playwright)('pages tranche, second pass from the need', () => {
  for (const skin of SKINS) {
    for (const locale of LOCALES) {
      const w = WORDS[locale]
      describe(`${skin} / ${locale}`, () => {
        let instance: Instance
        let browser: BrowserOf
        beforeAll(async () => {
          instance = await launch('besoin-pages-ensemble', skin, locale)
          browser = await newBrowser()
        }, 180_000) // the instance boots and the browser starts: under a loaded pod 60 s was shorter than that
        afterAll(async () => {
          await browser?.close()
          await instance?.stop()
        })

        // P-4 step 6: a trail names each level; a page two folders down has exactly those two folders.
        // Breaks if the repair of the root trail drops or doubles a real folder.
        it('page_profonde_fil_ariane_nomme_ses_deux_dossiers', async () => {
          for (const theme of THEMES)
            for (const size of SIZES) {
              const { context, page } = await visit(browser, instance.url, locale, theme, size, '/page/dossier/sous/profonde')
              await page.waitForFunction(() => document.querySelectorAll('nav.adestia-crumbs button').length >= 3, null, { timeout: patience(15_000) })
              await indexLoaded(page)
              const trail = await crumbs(page)
              expect(trail.map((t) => t.toLowerCase()), `${theme} ${size}`).toEqual([w.home.toLowerCase(), 'dossier', 'sous', 'page profonde'])
              await shot(page, `profonde-${skin}-${locale}-${theme}-${size}`)
              await context.close()
            }
        }, patience(180_000))

        // P-4 step 6, exclusion: opening the editor on a root page does not make a folder appear in its trail.
        it('racine_en_edition_fil_ariane_sans_dossier_invente', async () => {
          const { context, page } = await visit(browser, instance.url, locale, 'light', 'desk', '/page/racine')
          await page.waitForFunction(() => /Page à la racine/.test(document.querySelector('nav.adestia-crumbs')?.textContent ?? ''), null, { timeout: patience(15_000) })
          await page.getByRole('button', { name: w.edit, exact: true }).click()
          await page.getByRole('button', { name: w.done, exact: true }).waitFor({ timeout: patience(15_000) })
          await indexLoaded(page)
          expect(await crumbs(page)).toEqual([w.home, 'Page à la racine'])
          await shot(page, `racine-edition-${skin}-${locale}`)
          await context.close()
        }, patience(60_000))

        // P-4 step 9: a read-only page shows each diagnostic in the instance's language, the block name as written.
        // Breaks if the sentence for a block that needs content is shown untranslated (or only in English).
        it('lecture_seule_dit_quun_bloc_a_besoin_de_contenu_dans_la_langue', async () => {
          for (const theme of THEMES)
            for (const size of SIZES) {
              const { context, page } = await visit(browser, instance.url, locale, theme, size, '/page/callout-vide')
              await page.waitForSelector('.adestia-editor__raw', { timeout: patience(15_000) })
              const flat = ((await page.evaluate(() => document.querySelector('.adestia-editor')!.textContent ?? '')) as string).replace(/\s+/g, ' ')
              expect(flat, `${theme} ${size}`).toContain(NEEDS_CONTENT[locale].sentence)
              const other = locale === 'fr' ? NEEDS_CONTENT.en.sentence : NEEDS_CONTENT.fr.sentence
              expect(flat).not.toContain(other)
              await shot(page, `callout-vide-${skin}-${locale}-${theme}-${size}`)
              await context.close()
            }
        }, patience(180_000))

        // P-5 step 6 / E-4: a save the vocabulary refuses shows its first diagnostic in the instance's language
        // in the save status, and the editor stays open with its text. Breaks if the status shows the English sentence
        // under `fr`, or closes the editor.
        it('sauvegarde_refusee_dit_le_diagnostic_dans_la_langue_et_garde_lediteur', async () => {
          for (const [i, theme] of THEMES.entries()) {
            const { context, page } = await visit(browser, instance.url, locale, theme, 'desk', `/page/refus-${i}`)
            await indexLoaded(page)
            await page.getByRole('button', { name: w.edit, exact: true }).click()
            // armed BEFORE the typing that triggers the save: the answer to the PUT that carries the empty callout is the first signal
            // (an earlier autosave, mid-typing, answers 'Saved' and is not the refusal)
            const saveAnswered = page
              .waitForResponse((r: any) => r.request().method() === 'PUT' && /:::callout/.test(r.request().postData() ?? '') && new RegExp(`/api/pages/refus-${i}(\\.md)?(\\?.*)?$`).test(r.url()), { timeout: patience(60_000) })
              .catch(() => null)
            // the editor is mounted and holds the page text: the signal that a click lands on the real paragraph
            await page.waitForFunction(() => [...document.querySelectorAll('.ProseMirror')].some((e) => (e.textContent ?? '').includes('Corps.')), null, { timeout: patience(45_000) })
            // saves the page makes while it is being typed into (the autosave of the intermediate text): counted from
            // before the first keystroke, so Enter is not pressed while one is in flight — its answer would rebase the
            // editor under the block just picked and the refusal would never leave
            const puts: string[] = []
            let inFlight = 0
            const isSave = (r: any) => r.method() === 'PUT' && r.url().includes(`/api/pages/refus-${i}`)
            page.on('request', (r: any) => { if (isSave(r)) inFlight++ })
            page.on('requestfinished', (r: any) => { if (isSave(r)) inFlight-- })
            page.on('requestfailed', (r: any) => { if (isSave(r)) inFlight-- })
            page.on('response', (r: any) => { if (isSave(r.request())) puts.push(String(r.status())) })
            await page.locator('.ProseMirror').last().getByText('Corps.').click()
            await page.keyboard.press('End')
            await page.keyboard.press('Enter')
            // The slash menu can lose the Enter under load: an autosave of the intermediate text answers between the
            // checks and the keystroke, rebases the editor and closes the menu. The signal is the block itself: until it
            // is in the editor, the line is cleared and the menu opened again (3 attempts), then the wait blames the pick.
            const callout = page.locator('.ProseMirror [data-block="callout"]').first()
            const menuFiltered = (ms: number) => page.waitForFunction(() => {
              const menu = document.querySelector('.milkdown-slash-menu') as HTMLElement | null
              return !!menu && menu.dataset.show === 'true' && /callout/.test(menu.innerText) && !/Heading/.test(menu.innerText)
            }, null, { timeout: ms })
            let picked = false
            for (let attempt = 0; attempt < 3 && !picked; attempt++) {
              if (attempt > 0) {
                // a rebase by an autosave answer may have dropped the empty line and the focus with it: land again at the end of
                // the document, and open a new empty line only if the caret is not already on one
                await page.locator('.ProseMirror').last().getByText('Corps.').click()
                await page.keyboard.press('Control+End')
                const line = await page.evaluate(() => (window.getSelection()?.anchorNode?.textContent ?? '').trim())
                if (line.startsWith('/')) await page.keyboard.press('Shift+Home') // what is left of the last try: typed over
                else if (line !== '') await page.keyboard.press('Enter') // no empty line left: a new one
              }
              await page.keyboard.type('/')
              const last = attempt === 2
              // a menu that never opens (the '/' lost to a rebase under load) is a failed attempt, not a verdict: only the last one blames it
              const opened = await page.locator('.milkdown-slash-menu').first().waitFor({ state: 'visible', timeout: last ? patience(45_000) : patience(10_000) }).then(() => true, () => false)
              if (!opened) {
                if (last) throw new Error(`the slash menu never opened after 3 attempts (saves seen: [${puts.join(',')}])`)
                continue
              }
              await page.keyboard.type('callout')
              // the menu has filtered itself down to the block: the proof Enter will pick it
              const filtered = await menuFiltered(last ? patience(30_000) : patience(10_000)).then(() => true, () => false)
              if (!filtered) {
                if (last) throw new Error(`the slash menu never filtered down to the callout after 3 attempts (saves seen: [${puts.join(',')}])`)
                continue
              }
              // no save in flight: the signal that the editor is at rest and Enter lands on the menu alone
              for (const start = Date.now(); inFlight > 0; ) {
                if (Date.now() - start > patience(30_000)) throw new Error(`an autosave never answered before the block was picked (saves seen: [${puts.join(',')}])`)
                // pause fixe : poll interval while a save is in flight
                await page.waitForTimeout(patience(50))
              }
              await page.keyboard.press('Enter') // an empty :::callout, which the vocabulary refuses at save
              // the proof the keystroke landed on the menu: the block is in the editor. Without it an Enter that fell
              // through as a newline would leave no refusal to wait for, and the wait below would blame the save
              picked = await callout.waitFor({ state: 'attached', timeout: attempt === 2 ? patience(45_000) : patience(10_000) }).then(() => true, () => false)
            }
            if (!picked) {
              await shot(page, `refus-ECHEC-bloc-${skin}-${locale}-${theme}`)
              throw new Error(`the callout never entered the editor: Enter did not pick the block, so no refusal could leave (saves seen: [${puts.join(',')}])`)
            }
            expect(await saveAnswered, `the save never left: no PUT carrying the empty callout was answered (l'enregistrement n'est jamais parti); PUT statuses seen: [${puts.join(',')}]`).not.toBeNull()
            // first signal above: the save left and the server answered it; second signal: the status carries the refusal
            const flat = () => page.evaluate(() => (document.querySelector('.adestia-canvas__body') as HTMLElement).innerText.replace(/[\u00a0\u202f\s]+/g, ' '))
            const want = NEEDS_CONTENT[locale].saved
            await page
              .waitForFunction((t: string) => (document.querySelector('.adestia-canvas__body') as HTMLElement).innerText.replace(/[\u00a0\u202f\s]+/g, ' ').includes(t), want, { timeout: 45_000 })
              .catch(async (error: unknown) => {
                await shot(page, `refus-ECHEC-${skin}-${locale}-${theme}`)
                throw new Error(`the answer came without the status text (la réponse est venue sans le texte du statut): ${String(error)}\nstatus read: ${(await flat()).slice(-400)}`)
              })
            const other = locale === 'fr' ? NEEDS_CONTENT.en.saved : NEEDS_CONTENT.fr.saved
            expect(await flat(), `${theme}`).not.toContain(other)
            expect(await page.getByRole('button', { name: w.done, exact: true }).count(), 'the editor stays open').toBe(1)
            expect(await flat(), 'the text stays').toContain('Corps.')
            await shot(page, `refus-${skin}-${locale}-${theme}`)
            await context.close()
          }
        }, 300_000)

        // P-6 step 4 / E-6: the popover stays below the header and the bands even when its block is the first
        // one of the page, right under the bands; at 1440 px and on a phone, in both themes.
        it('reglages_de_bloc_en_haut_de_page_ne_recouvrent_ni_entete_ni_bandeaux', async () => {
          for (const theme of THEMES)
            for (const size of SIZES) {
              const { context, page } = await visit(browser, instance.url, locale, theme, size, '/page/haut')
              const label = `${theme} ${size}`
              // a wait that runs out says which theme and size, and what it was waiting for
              const blame = (wanted: string) => (error: unknown) => {
                throw new Error(`${label}: ${wanted} (never came): ${String(error)}`)
              }
              try {
                await page.waitForSelector('.adestia-problems', { timeout: patience(15_000) }).catch(blame('the problems band on the page'))
                await page.getByRole('button', { name: w.edit, exact: true }).click().catch(blame('the Edit button, clickable'))
                await page.waitForSelector('[data-block="callout"]', { timeout: patience(15_000) }).catch(blame('the callout block in the editor'))
                await page.locator('[data-block="callout"]').hover({ timeout: patience(3_000) }).catch(() => undefined) // a touch screen has no hover
                await page.getByRole('button', { name: w.block }).first().click().catch(blame('the block settings button, clickable'))
                await page.waitForSelector('.adestia-popover', { timeout: patience(10_000) }).catch(blame('the block settings popover'))
                // The popover places itself in steps (hidden at 0,0, then placed, then re-placed as the form fills and fonts
                // arrive), and a band can appear or change height under load, which re-places the popover a frame later:
                // wait for the signal that the WHOLE set is settled — popover visible, and the rectangles of the popover, the
                // canvas header and every band, and the number of bands, identical on 5 consecutive frames.
                await page.waitForFunction(
                  () =>
                    new Promise<boolean>((resolve) => {
                      const box = (e: Element) => {
                        const r = e.getBoundingClientRect()
                        return `${r.top}|${r.left}|${r.width}|${r.height}`
                      }
                      const key = (el: Element) => {
                        const header = document.querySelector('.adestia-canvas__header')
                        const bands = [...document.querySelectorAll('.adestia-problems')]
                        return [box(el), header ? box(header) : 'no-header', String(bands.length), ...bands.map(box)].join('#')
                      }
                      let last = ''
                      let same = 0
                      const frame = () => {
                        const el = document.querySelector('.adestia-popover')
                        if (!el || !el.isConnected || getComputedStyle(el).visibility === 'hidden') return resolve(false)
                        const k = key(el)
                        same = k === last ? same + 1 : 0
                        last = k
                        if (same >= 5) return resolve(true)
                        requestAnimationFrame(frame)
                      }
                      requestAnimationFrame(frame)
                    }),
                  undefined,
                  { timeout: patience(20_000) },
                ).catch(blame('the popover, the header and the bands settled on 5 consecutive frames'))
                const g = (await page.evaluate(() => {
                  const rect = (e: Element) => {
                    const r = e.getBoundingClientRect()
                    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
                  }
                  const header = document.querySelector('.adestia-canvas__header')
                  return {
                    pop: rect(document.querySelector('.adestia-popover')!),
                    header: header ? rect(header) : null,
                    bands: [...document.querySelectorAll('.adestia-problems')].map(rect),
                    vw: innerWidth,
                    vh: innerHeight,
                  }
                })) as { pop: Box; header: Box | null; bands: Box[]; vw: number; vh: number }
                const overlaps = (a: Box, b: Box) => a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5 && a.left < b.right - 0.5 && a.right > b.left + 0.5
                expect(g.header, `${label}: the canvas header exists`).not.toBeNull()
                expect(overlaps(g.pop, g.header!), `${label}: covers the canvas header`).toBe(false)
                for (const band of g.bands.filter((b) => b.bottom > 0 && b.top < g.vh)) expect(overlaps(g.pop, band), `${label}: covers a band`).toBe(false)
                expect(g.pop.top, `${label}: above the viewport`).toBeGreaterThanOrEqual(0)
                expect(g.pop.right, `${label}: right of the viewport`).toBeLessThanOrEqual(g.vw + 0.5)
                expect(g.pop.bottom, `${label}: below the viewport`).toBeLessThanOrEqual(g.vh + 0.5)
                await shot(page, `reglages-haut-${skin}-${locale}-${theme}-${size}`)
              } finally {
                await context.close()
              }
            }
        }, patience(240_000))

        // P-4 step 5 / E-5: the editor shows the fields of a CRLF page as it shows those of its LF twin.
        // Breaks if the properties of a page whose lines end in \r\n come up empty.
        it('editeur_montre_les_champs_dune_page_crlf_comme_ceux_de_sa_jumelle_lf', async () => {
          const read = async (route: string, title: string) => {
            const { context, page } = await visit(browser, instance.url, locale, 'light', 'desk', route)
            try {
              // Each step waits for the proof that the previous one landed, never for a duration: the page loaded,
              // the editor mounted (its Done button), the gear drawn, the popover open AND filled (title is non-empty).
              const edit = page.getByRole('button', { name: w.edit, exact: true })
              await edit.waitFor({ timeout: patience(20_000) })
              // The editor reads what the plugins contribute (the vocabulary behind the selects) when it MOUNTS; the index
              // answers only after the plugins are loaded. Open the editor before that and the properties come up as
              // bare text fields, whatever the page says.
              await indexLoaded(page)
              await edit.click()
              await page.getByRole('button', { name: w.done, exact: true }).waitFor({ timeout: patience(20_000) })
              const gear = page.locator('.adestia-editor__meta-gear')
              await gear.waitFor({ state: 'visible', timeout: patience(20_000) })
              // A click that lands while the editor is still remounting is lost: click again until the popover is there.
              const deadline = Date.now() + patience(20_000)
              while (!(await page.locator('.adestia-popover').count()) && Date.now() < deadline) {
                await gear.click()
                await page.locator('.adestia-popover').waitFor({ timeout: patience(2_000) }).catch(() => null)
              }
              // the fields are filled: the first input carries the title, read from the page, not an empty form
              await page.waitForFunction(
                (t: string) => (document.querySelector('.adestia-popover input') as HTMLInputElement | null)?.value === t,
                title,
                { timeout: patience(30_000) },
              )
              const fields = (await page.evaluate(() => ({
                inputs: [...document.querySelectorAll('.adestia-popover input')].map((i) => (i as HTMLInputElement).value),
                selects: [...document.querySelectorAll('.adestia-popover select')].map((s) => (s as HTMLSelectElement).value),
              }))) as { inputs: string[]; selects: string[] }
              await shot(page, `proprietes-${route.slice(6)}-${skin}-${locale}`)
              return fields
            } finally {
              await context.close()
            }
          }
          const crlf = await read('/page/editeur-crlf', 'Fiche éditeur CRLF')
          const lf = await read('/page/editeur-lf', 'Fiche éditeur LF')
          expect(crlf.inputs[0]).toBe('Fiche éditeur CRLF')
          expect(lf.inputs[0]).toBe('Fiche éditeur LF')
          for (const f of [crlf, lf]) {
            expect(f.selects).toContain('ouverte') // status
            expect(f.selects).toContain('bois') // cat
            expect(f.inputs).toContain('cuisine') // role
          }
          expect(crlf.selects).toEqual(lf.selects)
          expect(crlf.inputs.slice(1)).toEqual(lf.inputs.slice(1))
        }, patience(120_000))

        // P-12 step 5 / E-23: `at:`, `enabled:` and `until:` of a CRLF note read as those of its LF twin.
        // Breaks if one of the three keys is lost on `\r\n` lines (the note then reads as a plain `every:` note or as invalid).
        it('planif_lit_at_enabled_et_until_dune_note_crlf_comme_ceux_dune_note_lf', async () => {
          for (const theme of THEMES)
            for (const size of SIZES) {
              const { context, page } = await visit(browser, instance.url, locale, theme, size, '/planif')
              try {
                const titles = ['Note at CRLF', 'Note at LF', 'Note coupée CRLF', 'Note coupée LF', 'Note mission CRLF', 'Note mission LF', 'Note CRLF valide', 'Note LF valide', 'Note CRLF trop rapide']
                // every title must be rendered before the rows are read: the notes arrive one by one
                await page.waitForFunction((expected: string[]) => {
                  const text = document.querySelector('.adestia-canvas__body')?.textContent ?? ''
                  return expected.every((title: string) => text.includes(title))
                }, titles, { timeout: patience(15_000) })
                const all = await lines(page, '.adestia-canvas__body')
                const row = (title: string): string[] => {
                  const from = all.indexOf(title)
                  expect(from, `${title} is listed`).toBeGreaterThanOrEqual(0)
                  let to = all.length
                  for (const t of titles) if (all.indexOf(t) > from && all.indexOf(t) < to) to = all.indexOf(t)
                  const end = all.findIndex((l, i) => i > from && /^(＋|\+)/.test(l))
                  return all.slice(from + 1, end >= 0 ? Math.min(to, end) : to)
                }
                const label = `${theme} ${size}`
                // at: the fixed time is what the row shows
                expect(row('Note at CRLF'), label).toContain('08:00')
                expect(row('Note at CRLF'), label).toEqual(row('Note at LF'))
                // until: the mission's deadline is shown
                expect(row('Note mission CRLF').join(' '), label).toContain('2099-12-31')
                expect(row('Note mission CRLF'), label).toEqual(row('Note mission LF'))
                // enabled: false: the CRLF note reads as suspended like its twin, and not as the plain every: note
                expect(row('Note coupée CRLF'), label).toEqual(row('Note coupée LF'))
                expect(row('Note coupée LF'), 'the suspended note differs from a running one').not.toEqual(row('Note LF valide'))
                expect(row('Note coupée CRLF'), label).not.toEqual(row('Note CRLF valide'))
                await shot(page, `planif-cles-${skin}-${locale}-${theme}-${size}`)
              } finally {
                await context.close()
              }
            }
        }, patience(180_000))
      })
    }
  }
})
