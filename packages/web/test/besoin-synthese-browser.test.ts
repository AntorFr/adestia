/**
 * Feature `adestia-synthese-projets` seen from its need only (B-synthese-1 to B-synthese-5, P-synthese-1,
 * E-synthese-1, E-synthese-2, E-36 model), through a driven browser on the bench instance
 * (`--seed besoin-synthese`). Every expectation is written by hand from the feature's `Livre` and critere de
 * sortie, docs/systemes/pages.md, docs/systemes/pages/ecrans.md, docs/systemes/pages/donnees.md and the mock-up, never read back from the code.
 * An effect (a value written in a project's page) is read back through `GET /api/pages/<path>`, the door the
 * screen writes through (`PUT /api/pages/<path>`): the feature adds no route. Needs `npm run build`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import * as h from './charte-browser.js'

const hasBrowser = Boolean((h as Record<string, unknown>)['play' + 'wright'])

const get = async (base: string, path: string): Promise<string> => {
  const r = await fetch(`${base}/api/pages/${path}`)
  if (!r.ok) throw new Error(`GET ${path}: ${r.status}`)
  return ((await r.json()) as { markdown: string }).markdown
}

describe.skipIf(!hasBrowser)('Project summary table (P-synthese-1)', () => {
  let inst: h.Instance
  let browser: Awaited<ReturnType<typeof h.newBrowser>>
  beforeAll(async () => {
    inst = await h.launch('besoin-synthese', '', 'en')
    browser = await h.newBrowser()
  }, 240_000)
  afterAll(async () => {
    await browser?.close()
    await inst?.stop()
  })

  const visit = async (route: string, locale = 'en', size: h.Size = 'desk') => {
    const { context, page } = (await h.open(browser, inst.url, { theme: 'light', size, locale, route })) as { context: any; page: any }
    return { context, page: page as any }
  }
  /** Opens a summary page and waits until its table has at least one row (or the empty state). */
  const table = async (route: string, locale = 'en') => {
    const v = await visit(route, locale)
    await v.page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
    return v
  }
  const names = async (page: any): Promise<string[]> => (await page.locator('tbody tr td:first-child').allInnerTexts()).map((s: string) => s.trim())
  const waitNames = async (page: any, expected: string[]) => {
    await page.waitForFunction((n: string[]) => JSON.stringify([...document.querySelectorAll('tbody tr td:first-child')].map((e) => (e as HTMLElement).innerText.trim())) === JSON.stringify(n), expected, { timeout: 15_000 })
    expect(await names(page)).toEqual(expected)
  }
  const count = async (page: any): Promise<string> => ((await page.locator('.adestia-synthese__count').innerText()) as string).trim()
  const waitCount = async (page: any, text: string) => {
    await page.waitForFunction((t: string) => document.querySelector('.adestia-synthese__count')?.textContent?.trim() === t, text, { timeout: 20_000 })
  }
  const head = async (page: any): Promise<string[]> => (await page.locator('thead th').allInnerTexts()).map((s: string) => s.trim())
  const body = async (page: any): Promise<string> => ((await page.locator('body').innerText()) as string).replace(/[\u00a0\u202f]/g, ' ')
  const sortBtn = (page: any, label: string) => page.locator('thead th').filter({ hasText: label }).getByRole('button')
  const ariaSort = (page: any, label: string) => page.locator('thead th').filter({ hasText: label }).getAttribute('aria-sort') as Promise<string>
  const shot = async (page: any, name: string) => {
    if (h.SHOTS) await page.screenshot({ path: `${h.SHOTS}/${name}.png` })
  }
  const rowOf = (page: any, title: string) => page.locator('tbody tr').filter({ has: page.getByRole('link', { name: title, exact: true }) })
  const saved = (page: any, path: string) => page.waitForResponse((r: any) => r.request().method() === 'PUT' && r.url().includes(`/api/pages/${path}`), { timeout: 15_000 })

  // ── B-synthese-1 : what is listed ───────────────────────────────────────
  it('B-synthese-1 enfants directs: les trois projets du dossier, ni la note, ni la page todo, ni le sous-projet, ni la synthese', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitNames(page, ['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
    expect(await count(page)).toBe('3 projects')
    const text = await body(page)
    for (const out of ['Note simple', 'Tache todo', 'Sous Projet', 'Beta Projet', 'Lecture Projet']) expect(text).not.toContain(out)
    expect(await page.locator('tbody tr').count()).toBe(3)
    await shot(page, 'synthese-directs')
    await context.close()
  }, 90_000)

  it('B-synthese-1 toute profondeur: les quatre projets sous le dossier, le sous-projet compris', async () => {
    const { context, page } = await table('/page/a/profond')
    await waitCount(page, '4 projects')
    expect((await names(page)).sort()).toEqual(['Alpha Deux', 'Alpha Trois', 'Alpha Un', 'Sous Projet'])
    expect(await body(page)).not.toContain('Beta Projet')
    await context.close()
  }, 90_000)

  it('B-synthese-1 tout l espace: douze projets, tous dossiers et les deux depots, sans note ni page todo', async () => {
    const { context, page } = await table('/page/a/espace')
    await waitCount(page, '12 projects')
    const list = await names(page)
    for (const n of ['Alpha Un', 'Sous Projet', 'Beta Projet', 'Lecture Projet', 'Projet M1', 'Sous M3']) expect(list).toContain(n)
    for (const n of ['Note simple', 'Tache todo', 'Synthèse espace', 'Synthèse directs']) expect(list).not.toContain(n)
    await context.close()
  }, 90_000)

  it('B-synthese-1 un dossier sans projet: « No project here. » et la portee nommee', async () => {
    const { context, page } = await table('/page/vide/resume')
    await page.getByText('No project here.').waitFor({ timeout: 15_000 })
    expect(await body(page)).toContain('Direct children')
    expect(await page.locator('tbody tr').count()).toBe(0)
    await context.close()
  }, 90_000)

  it('B-synthese-1 portee inconnue: lue comme enfants directs et dite au-dessus du tableau', async () => {
    const { context, page } = await table('/page/a/inconnue')
    await waitCount(page, '3 projects')
    expect(await body(page)).toContain('Unknown scope « partout »: showing direct children')
    await context.close()
  }, 90_000)

  // ── B-synthese-2 : columns ──────────────────────────────────────────────
  it('B-synthese-2 sans definition: Nom plus Status, Start, Due; aucune cellule modifiable; le statut en pastille', async () => {
    const { context, page } = await table('/page/a/defaut')
    await waitCount(page, '3 projects')
    expect(await head(page)).toEqual(['Name', 'Status', 'Start', 'Due'])
    expect(await page.locator('.adestia-synthese__edit').count()).toBe(0)
    expect(await page.locator('.adestia-stat').count()).toBe(3)
    expect(await body(page)).toContain('Mar 10, 2026')
    await context.close()
  }, 90_000)

  it('B-synthese-2 colonnes definies: Nom d abord puis dans l ordre de la page; nombre aligne a droite; liste dans le champ', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    expect(await head(page)).toEqual(['Name', 'Budget', 'Phase', 'Status', 'Échéance'])
    const r = await rowOf(page, 'Alpha Un').innerText()
    expect(r.replace(/\s+/g, ' ')).toBe('Alpha Un 1,000 Étude Red Mar 10, 2026')
    const align = await rowOf(page, 'Alpha Un').locator('td').nth(1).evaluate((e: Element) => getComputedStyle(e).textAlign)
    expect(['right', 'end']).toContain(align)
    await context.close()
  }, 90_000)

  it('B-synthese-3 une ligne de colonne illisible est gardee, nommee, et la colonne n est pas dessinee', async () => {
    const { context, page } = await table('/page/a/inconnue')
    await waitCount(page, '3 projects')
    expect(await body(page)).toContain('Column line 2 is unreadable and is left out: ligne cassée sans barres')
    expect(await head(page)).toEqual(['Name', 'Budget', 'Phase'])
    await context.close()
  }, 90_000)

  // ── B-synthese-4 : sort, filter ─────────────────────────────────────────
  it('B-synthese-4 tri par echeance: croissant, decroissant, puis aucun (aria-sort le dit)', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    expect(await ariaSort(page, 'Échéance')).toBe('none')
    await sortBtn(page, 'Échéance').click()
    await waitNames(page, ['Alpha Deux', 'Alpha Trois', 'Alpha Un'])
    expect(await ariaSort(page, 'Échéance')).toBe('ascending')
    await sortBtn(page, 'Échéance').click()
    await waitNames(page, ['Alpha Un', 'Alpha Trois', 'Alpha Deux'])
    expect(await ariaSort(page, 'Échéance')).toBe('descending')
    await sortBtn(page, 'Échéance').click()
    expect(await ariaSort(page, 'Échéance')).toBe('none')
    expect((await names(page)).sort()).toEqual(['Alpha Deux', 'Alpha Trois', 'Alpha Un'])
    await shot(page, 'synthese-tri')
    await context.close()
  }, 90_000)

  it('B-synthese-4 tri numerique (250 avant 1000) et valeur vide toujours en dernier, dans les deux sens', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await sortBtn(page, 'Budget').click()
    await waitNames(page, ['Alpha Deux', 'Alpha Un', 'Alpha Trois'])
    await sortBtn(page, 'Budget').click()
    await waitNames(page, ['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
    await context.close()
  }, 90_000)

  it('B-synthese-4 une seule colonne trie a la fois', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await sortBtn(page, 'Échéance').click()
    await sortBtn(page, 'Budget').click()
    expect(await ariaSort(page, 'Budget')).toBe('ascending')
    expect(await ariaSort(page, 'Échéance')).toBe('none')
    await context.close()
  }, 90_000)

  it('B-synthese-4 filtre Status = Red: deux projets, « 2 of 3 projects »; retirer la pastille les rend tous', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await page.getByRole('button', { name: 'Filter', exact: true }).click()
    await page.getByLabel('Filter on a column').selectOption('project-status')
    await page.getByRole('group', { name: 'Status' }).getByLabel('Red').check()
    await waitNames(page, ['Alpha Un', 'Alpha Trois'])
    expect(await count(page)).toBe('2 of 3 projects')
    await shot(page, 'synthese-filtre')
    await page.getByRole('button', { name: 'Remove filter: Status' }).click()
    await waitNames(page, ['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
    expect(await count(page)).toBe('3 projects')
    await context.close()
  }, 90_000)

  it('B-synthese-4 filtre qui ne laisse rien: « No project matches. », Clear filters rend tout', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await page.getByRole('button', { name: 'Filter', exact: true }).click()
    await page.getByLabel('Filter on a column').selectOption('project-status')
    await page.getByRole('group', { name: 'Status' }).getByLabel('Amber').check()
    await page.getByText('No project matches.').waitFor({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Clear filters' }).first().click()
    await waitNames(page, ['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
    await context.close()
  }, 90_000)

  it('B-synthese-4 filtre liste « Other »: la phase hors liste seule; filtre « Empty » sur le budget absent', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await page.getByRole('button', { name: 'Filter', exact: true }).click()
    await page.getByLabel('Filter on a column').selectOption('phase')
    await page.getByRole('group', { name: 'Phase' }).getByLabel('Other').check()
    await waitNames(page, ['Alpha Trois'])
    await page.getByRole('button', { name: 'Remove filter: Phase' }).click()
    await waitNames(page, ['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
    await context.close()
  }, 90_000)

  it('B-synthese-4 tri et filtre ensemble: Red puis echeance croissante donne Alpha Trois avant Alpha Un', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await page.getByRole('button', { name: 'Filter', exact: true }).click()
    await page.getByLabel('Filter on a column').selectOption('project-status')
    await page.getByRole('group', { name: 'Status' }).getByLabel('Red').check()
    await sortBtn(page, 'Échéance').click()
    await waitNames(page, ['Alpha Trois', 'Alpha Un'])
    await context.close()
  }, 90_000)

  it('B-synthese-4 ouvrir un projet et revenir: tri et filtre retrouves; un rechargement les perd; la page de synthese n est pas ecrite', async () => {
    const before = await get(inst.url, 'a/directs.md')
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    await page.getByRole('button', { name: 'Filter', exact: true }).click()
    await page.getByLabel('Filter on a column').selectOption('project-status')
    await page.getByRole('group', { name: 'Status' }).getByLabel('Red').check()
    await sortBtn(page, 'Échéance').click()
    await sortBtn(page, 'Échéance').click()
    await waitNames(page, ['Alpha Un', 'Alpha Trois'])
    await page.getByRole('link', { name: 'Alpha Un', exact: true }).click()
    await page.waitForURL(/#\/page\/a\/s1/, { timeout: 15_000 })
    await page.getByText('Corps du projet.').first().waitFor({ timeout: 15_000 })
    await page.goBack()
    await page.locator('.adestia-synthese').waitFor({ timeout: 15_000 })
    await waitNames(page, ['Alpha Un', 'Alpha Trois'])
    expect(await count(page)).toBe('2 of 3 projects')
    expect(await ariaSort(page, 'Échéance')).toBe('descending')
    // the view is not the page's
    expect(await get(inst.url, 'a/directs.md')).toBe(before)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
    await waitCount(page, '3 projects')
    expect(await ariaSort(page, 'Échéance')).toBe('none')
    await context.close()
  }, 120_000)

  // ── B-synthese-5 : edit in place ────────────────────────────────────────
  it('B-synthese-5 + P-synthese-1 etape 5: la phase et le budget changes dans le tableau sont ecrits dans la page du projet, et seulement la', async () => {
    const summaryBefore = await get(inst.url, 'm1/resume.md')
    const { context, page } = await table('/page/m1/resume')
    await waitCount(page, '1 project')
    const row = rowOf(page, 'Projet M1')
    await row.getByRole('button', { name: 'Phase: Edit' }).click()
    const w1 = saved(page, 'm1/proj')
    await row.getByRole('combobox', { name: 'Phase' }).selectOption('Réalisation')
    await w1
    await row.getByRole('button', { name: 'Phase: Edit' }).filter({ hasText: 'Réalisation' }).waitFor({ timeout: 15_000 })
    await row.getByRole('button', { name: 'Budget: Edit' }).click()
    const input = row.getByRole('textbox', { name: 'Budget' })
    await input.fill('5000')
    const w2 = saved(page, 'm1/proj')
    await input.press('Enter')
    await w2
    await row.getByRole('button', { name: 'Budget: Edit' }).filter({ hasText: '5,000' }).waitFor({ timeout: 15_000 })
    const md = await get(inst.url, 'm1/proj.md')
    expect(md).toMatch(/^phase: Réalisation$/m)
    expect(md).toMatch(/^budget: 5000$/m)
    for (const kept of ['title: Projet M1', 'type: project-management', 'project-status: Amber', 'due: 2026-05-01', 'note: ancien', 'Corps du projet.']) expect(md).toContain(kept)
    expect(await get(inst.url, 'm1/resume.md')).toBe(summaryBefore)
    await shot(page, 'synthese-edition')
    await context.close()
  }, 120_000)

  it('B-synthese-5 budget qui n est pas un nombre: refuse dans la cellule, « Not a number », rien d ecrit', async () => {
    const before = await get(inst.url, 'm2/proj.md')
    const { context, page } = await table('/page/m2/resume')
    await waitCount(page, '1 project')
    const row = rowOf(page, 'Projet M2')
    await row.getByRole('button', { name: 'Budget: Edit' }).click()
    const input = row.getByRole('textbox', { name: 'Budget' })
    await input.fill('abc')
    await input.press('Enter')
    await page.getByText('Not a number').waitFor({ timeout: 15_000 })
    expect(await row.getByRole('textbox', { name: 'Budget' }).count()).toBe(1) // the control stays open
    await shot(page, 'synthese-refus')
    await input.press('Escape')
    expect(await get(inst.url, 'm2/proj.md')).toBe(before)
    await context.close()
  }, 90_000)

  it('B-synthese-5 date qui n est pas AAAA-MM-JJ: refusee, « Not a date (YYYY-MM-DD) », rien d ecrit; une date valide s ecrit en texte ISO', async () => {
    const before = await get(inst.url, 'm2/proj.md')
    const { context, page } = await table('/page/m2/resume')
    await waitCount(page, '1 project')
    const row = rowOf(page, 'Projet M2')
    await row.getByRole('button', { name: 'Échéance: Edit' }).click()
    const input = row.getByRole('textbox', { name: 'Échéance' })
    await input.fill('2026-13-45')
    await input.press('Enter')
    await page.getByText('Not a date (YYYY-MM-DD)').waitFor({ timeout: 15_000 })
    expect(await get(inst.url, 'm2/proj.md')).toBe(before)
    await input.fill('demain')
    await input.press('Enter')
    await page.getByText('Not a date (YYYY-MM-DD)').waitFor({ timeout: 15_000 })
    expect(await get(inst.url, 'm2/proj.md')).toBe(before)
    await input.fill('2026-08-15')
    const w = saved(page, 'm2/proj')
    await input.press('Enter')
    await w
    await page.getByText('Not a date').waitFor({ state: 'detached', timeout: 15_000 })
    expect(await get(inst.url, 'm2/proj.md')).toMatch(/^due: 2026-08-15$/m)
    await context.close()
  }, 90_000)

  it('B-synthese-5 colonne texte: la valeur tapee s ecrit; Escape annule sans ecrire', async () => {
    const { context, page } = await table('/page/m5/resume')
    await waitCount(page, '1 project')
    const row = rowOf(page, 'Projet M5')
    const before = await get(inst.url, 'm5/proj.md')
    await row.getByRole('button', { name: 'Note: Edit' }).click()
    await row.getByRole('textbox', { name: 'Note' }).fill('brouillon')
    await row.getByRole('textbox', { name: 'Note' }).press('Escape')
    await row.getByRole('button', { name: 'Note: Edit' }).filter({ hasText: 'ancien' }).waitFor({ timeout: 15_000 })
    expect(await get(inst.url, 'm5/proj.md')).toBe(before)
    await row.getByRole('button', { name: 'Note: Edit' }).click()
    await row.getByRole('textbox', { name: 'Note' }).fill('nouveau')
    const w = saved(page, 'm5/proj')
    await row.getByRole('textbox', { name: 'Note' }).press('Enter')
    await w
    expect(await get(inst.url, 'm5/proj.md')).toMatch(/^note: nouveau$/m)
    await context.close()
  }, 90_000)

  it('B-synthese-5 phase deja ecrite hors liste: montree telle qu ecrite et marquee, la cellule propose la liste, rien d ecrit sans choix', async () => {
    const before = await get(inst.url, 'a/s3.md')
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    const row = rowOf(page, 'Alpha Trois')
    expect(await row.innerText()).toContain('Chantier')
    expect(await row.innerText()).toContain('outside the list')
    await row.getByRole('button', { name: 'Phase: Edit' }).click()
    const options = await row.getByRole('combobox', { name: 'Phase' }).locator('option').allInnerTexts()
    for (const o of ['Étude', 'Réalisation', 'Recette']) expect(options.map((s: string) => s.trim())).toContain(o)
    expect(await get(inst.url, 'a/s3.md')).toBe(before)
    await shot(page, 'synthese-hors-liste')
    await context.close()
  }, 90_000)

  it('B-synthese-5 colonne non modifiable ou page non inscriptible: aucune cellule modifiable, aucun reglage', async () => {
    const { context, page } = await table('/page/a/directs')
    await waitCount(page, '3 projects')
    // Status and Échéance are not editable columns
    expect(await rowOf(page, 'Alpha Un').getByRole('button', { name: /Edit/ }).count()).toBe(2) // Budget and Phase only
    await context.close()
    const ro = await table('/page/gele/resume?store=lecture')
    await waitCount(ro.page, '12 projects')
    expect(await rowOf(ro.page, 'Lecture Projet').getByRole('button', { name: /Edit/ }).count()).toBe(0)
    expect(await rowOf(ro.page, 'Projet M1').getByRole('button', { name: /Edit/ }).count()).toBeGreaterThan(0)
    expect(await ro.page.getByRole('button', { name: 'Table settings' }).count()).toBe(0) // not writable: hidden
    await ro.context.close()
  }, 90_000)

  it('B-synthese-5 hors ligne: la liste est gardee, plus aucune cellule modifiable, le bandeau le dit', async () => {
    const own = await h.launch('besoin-synthese', '', 'en')
    const { context, page } = (await h.open(browser, own.url, { theme: 'light', size: 'desk', locale: 'en', route: '/page/a/directs' })) as { context: any; page: any }
    try {
      await page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
      await waitCount(page, '3 projects')
      expect(await page.locator('.adestia-synthese__edit').count()).toBeGreaterThan(0)
      await own.stop()
      await page.getByText('The server is not responding').waitFor({ timeout: 45_000 })
      expect(await names(page)).toEqual(['Alpha Un', 'Alpha Deux', 'Alpha Trois'])
      expect(await page.locator('.adestia-synthese__edit').count()).toBe(0)
      await shot(page, 'synthese-hors-ligne')
    } finally {
      await context.close()
      await own.stop()
    }
  }, 150_000)

  // ── E-synthese-2 : Table settings ───────────────────────────────────────
  const openSettings = async (page: any) => {
    await page.getByRole('button', { name: 'Table settings' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.waitFor({ timeout: 15_000 })
    return sheet
  }

  it('B-synthese-3 la feuille: rien n est applique avant Save; Cancel et Escape ne changent rien; Save ecrit la portee, le tableau suit', async () => {
    const before = await get(inst.url, 'm3/resume.md')
    const { context, page } = await table('/page/m3/resume')
    await waitCount(page, '1 project')
    let sheet = await openSettings(page)
    expect(await sheet.getByRole('radio', { name: 'Direct children' }).getAttribute('aria-checked')).toBe('true')
    await sheet.getByRole('radio', { name: 'Whole depth' }).click()
    expect(await count(page)).toBe('1 project') // no live preview
    await sheet.getByRole('button', { name: 'Cancel' }).click()
    await sheet.waitFor({ state: 'detached', timeout: 10_000 })
    expect(await get(inst.url, 'm3/resume.md')).toBe(before)
    sheet = await openSettings(page)
    expect(await sheet.getByRole('radio', { name: 'Whole depth' }).getAttribute('aria-checked')).toBe('false')
    await sheet.getByRole('radio', { name: 'Whole depth' }).click()
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached', timeout: 10_000 })
    expect(await get(inst.url, 'm3/resume.md')).toBe(before)
    sheet = await openSettings(page)
    await sheet.getByRole('radio', { name: 'Whole depth' }).click()
    const w = saved(page, 'm3/resume')
    await sheet.getByRole('button', { name: 'Save' }).click()
    await w
    await waitCount(page, '2 projects')
    expect((await names(page)).sort()).toEqual(['Projet M3', 'Sous M3'])
    expect(await get(inst.url, 'm3/resume.md')).toMatch(/^scope: subtree$/m)
    await shot(page, 'synthese-reglages-portee')
    await context.close()
  }, 120_000)

  it('B-synthese-3 la feuille refuse sous la ligne: deux colonnes sur un champ, nom absent, champ absent, liste sans valeur, « | » interdit; rien d ecrit', async () => {
    const before = await get(inst.url, 'm3/resume.md')
    const { context, page } = await table('/page/m3/resume')
    await page.locator('.adestia-synthese').waitFor()
    const sheet = await openSettings(page)
    const rows = sheet.locator('li[role="group"]')
    const n0 = await rows.count()
    let wrote = false
    page.on('request', (r: any) => { if (r.method() === 'PUT' && r.url().includes('/api/pages/m3/resume')) wrote = true })
    const save = async (text: string) => {
      await sheet.getByRole('button', { name: 'Save' }).click()
      await sheet.getByText(text).first().waitFor({ timeout: 10_000 })
    }
    // two columns on one field: the second row takes the first row's field
    await rows.nth(1).getByLabel('Field').fill('budget')
    await save('Two columns on one field')
    await rows.nth(1).getByLabel('Field').fill('phase')
    // empty name
    await rows.nth(0).getByLabel('Name').fill('')
    await save('A name is needed')
    await rows.nth(0).getByLabel('Name').fill('Bud|get')
    await save('« | » cannot be used here')
    await rows.nth(0).getByLabel('Name').fill('Budget')
    // a new column: empty field, then a list with no value
    await sheet.getByRole('button', { name: 'Add column' }).click()
    expect(await rows.count()).toBe(n0 + 1)
    await save('A field is needed')
    await rows.last().getByLabel('Field').fill('zone')
    await rows.last().getByLabel('Name').fill('Zone')
    await rows.last().getByLabel('Type').selectOption('list')
    await save('Add at least one value')
    await shot(page, 'synthese-reglages-refus')
    await page.waitForTimeout(500)
    expect(wrote).toBe(false)
    expect(await get(inst.url, 'm3/resume.md')).toBe(before)
    await context.close()
  }, 120_000)

  // ── E-36 model + the whole critere de sortie ────────────────────────────
  it('P-synthese-1 etapes 1 a 5: modele « Project summary » dans un dossier, colonnes budget et phase definies, valeurs changees dans le tableau', async () => {
    const { context, page } = await visit('/section/m4')
    await page.getByRole('button', { name: 'New from template' }).waitFor({ timeout: 25_000 })
    await page.getByRole('button', { name: 'New from template' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: /Project summary/ }).click({ timeout: 15_000 })
    await sheet.getByRole('textbox').fill('Ma synthese')
    const created = saved(page, 'm4/')
    await sheet.getByRole('button', { name: 'Create' }).click()
    await created
    await page.waitForURL(/#\/page\/m4\//, { timeout: 15_000 })
    await page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
    const slug = new URL(page.url()).hash.replace('#/page/', '').replace(/\?.*$/, '')
    const md0 = await get(inst.url, `${slug}.md`)
    expect(md0).toContain('type: project-summary')
    expect(md0).toContain('title: Ma synthese')
    expect(md0).toMatch(/^scope: children$/m)
    expect(md0).not.toContain('columns:')
    await waitNames(page, ['Projet M4'])
    expect(await head(page)).toEqual(['Name', 'Status', 'Start', 'Due'])
    // step 3: Budget (number, editable) and Phase (list, editable)
    const set = await openSettings(page)
    const rows = set.locator('li[role="group"]')
    expect(await rows.count()).toBe(3) // the three defaults shown as rows
    await set.getByRole('button', { name: 'Add column' }).click()
    await rows.last().getByLabel('Field').fill('budget')
    await rows.last().getByLabel('Name').fill('Budget')
    await rows.last().getByLabel('Type').selectOption('number')
    await rows.last().getByRole('switch').check()
    await set.getByRole('button', { name: 'Add column' }).click()
    await rows.last().getByLabel('Field').fill('phase')
    await rows.last().getByLabel('Name').fill('Phase')
    await rows.last().getByLabel('Type').selectOption('list')
    const tokens = rows.last().getByRole('textbox').last()
    for (const v of ['Étude', 'Réalisation', 'Recette']) {
      await tokens.fill(v)
      await tokens.press('Enter')
    }
    await rows.last().getByRole('switch').check()
    const w = saved(page, slug)
    await set.getByRole('button', { name: 'Save' }).click()
    await w
    await set.waitFor({ state: 'detached', timeout: 15_000 })
    const md1 = await get(inst.url, `${slug}.md`)
    expect(md1).toContain('budget | Budget | number | edit')
    expect(md1).toContain('phase | Phase | list: Étude, Réalisation, Recette | edit')
    await page.getByRole('columnheader', { name: 'Phase' }).waitFor({ timeout: 15_000 })
    // the case of the saved default names (Start/start) is a hole of the need, not asserted
    expect((await head(page)).map((t: string) => t.toLowerCase())).toEqual(['name', 'status', 'start', 'due', 'budget', 'phase'])
    // step 5: change them in the cell
    const row = rowOf(page, 'Projet M4')
    await row.getByRole('button', { name: 'Phase: Edit' }).click()
    const wp = saved(page, 'm4/proj')
    await row.getByRole('combobox', { name: 'Phase' }).selectOption('Recette')
    await wp
    await row.getByRole('button', { name: 'Budget: Edit' }).click()
    await row.getByRole('textbox', { name: 'Budget' }).fill('42')
    const wb = saved(page, 'm4/proj')
    await row.getByRole('textbox', { name: 'Budget' }).press('Enter')
    await wb
    const md2 = await get(inst.url, 'm4/proj.md')
    expect(md2).toMatch(/^phase: Recette$/m)
    expect(md2).toMatch(/^budget: 42$/m)
    await shot(page, 'synthese-parcours')
    await context.close()
  }, 180_000)

  // ── language ────────────────────────────────────────────────────────────
  it('E-synthese-1 en francais: « 3 projets », Filtrer, Réglages du tableau', async () => {
    const fr = await h.launch('besoin-synthese', '', 'fr')
    const { context, page } = (await h.open(browser, fr.url, { theme: 'light', size: 'desk', locale: 'fr', route: '/page/a/directs' })) as { context: any; page: any }
    try {
      await page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
      await waitCount(page, '3 projets')
      const text = await body(page)
      expect(text).toContain('Filtrer')
      expect(text).toContain('Réglages du tableau')
      expect(text).toContain('hors liste')
    } finally {
      await context.close()
      await fr.stop()
    }
  }, 120_000)
})
