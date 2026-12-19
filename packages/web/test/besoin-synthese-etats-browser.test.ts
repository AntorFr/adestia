/**
 * Feature `adestia-synthese-projets`, the screen states that `besoin-synthese-browser.test.ts` leaves open:
 * the phone (Name frozen under a sideways scroll, controls always drawn), the dark theme, and the two
 * refusals of a write (« Write refused », « This page changed. Reload »). Written from docs/systemes/pages/ecrans.md
 * (E-synthese-1, states and « At rest ») and docs/systemes/pages.md (B-synthese-5), never from the code.
 * Bench instance `--seed besoin-synthese`; needs `npm run build`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import * as h from './charte-browser.js'

const hasBrowser = Boolean((h as Record<string, unknown>)['play' + 'wright'])

const get = async (base: string, path: string): Promise<string> => {
  const r = await fetch(`${base}/api/pages/${path}`)
  if (!r.ok) throw new Error(`GET ${path}: ${r.status}`)
  return ((await r.json()) as { markdown: string }).markdown
}

describe.skipIf(!hasBrowser)('Project summary screen states (E-synthese-1)', () => {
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

  const table = async (route: string, size: h.Size = 'desk', theme: h.Theme = 'light') => {
    const { context, page } = (await h.open(browser, inst.url, { theme, size, locale: 'en', route })) as { context: any; page: any }
    await page.locator('.adestia-synthese').waitFor({ timeout: 30_000 })
    await page.waitForFunction(() => document.querySelectorAll('tbody tr').length > 0, undefined, { timeout: 30_000 })
    return { context, page: page as any }
  }
  const shot = async (page: any, name: string) => {
    if (h.SHOTS) await page.screenshot({ path: `${h.SHOTS}/${name}.png` })
  }
  const row = (page: any, title: string) => page.locator('tbody tr').filter({ has: page.getByRole('link', { name: title, exact: true }) })

  it('E-synthese-1 telephone: la colonne Nom reste en place quand le tableau defile de cote, aucune carte', async () => {
    const { context, page } = await table('/page/m1/resume', 'phone')
    const link = page.getByRole('link', { name: 'Projet M1', exact: true })
    const before = await link.boundingBox()
    // the nearest ancestor that scrolls sideways
    const scrolled = await page.evaluate(() => {
      let el: HTMLElement | null = document.querySelector('tbody td')
      while (el && !(el.scrollWidth > el.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(el).overflowX))) el = el.parentElement
      if (!el) return -1
      el.scrollLeft = 300
      return el.scrollLeft
    })
    expect(scrolled).toBeGreaterThan(0) // the table does scroll sideways
    await page.waitForTimeout(200)
    const after = await link.boundingBox()
    expect(Math.round(after.x)).toBe(Math.round(before.x))
    expect(await page.locator('table').count()).toBe(1) // nothing wraps into a card
    await shot(page, 'synthese-telephone')
    await context.close()
  }, 120_000)

  it('E-synthese-1 telephone: les controles d une cellule modifiable sont dessines sans survol', async () => {
    const { context, page } = await table('/page/m1/resume', 'phone')
    const r = row(page, 'Projet M1')
    await r.getByRole('textbox', { name: 'Budget' }).waitFor({ state: 'attached', timeout: 15_000 })
    expect(await r.getByRole('textbox', { name: 'Budget' }).isVisible()).toBe(true)
    expect(await r.getByRole('combobox', { name: 'Phase' }).isVisible()).toBe(true)
    await context.close()
  }, 120_000)

  it('E-synthese-1 sombre: le tableau est dessine en fonce, texte clair, sans debordement de la page', async () => {
    const { context, page } = await table('/page/a/directs', 'desk', 'dark')
    const m = await page.evaluate(() => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number) as [number, number, number]
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      }
      const cell = document.querySelector('tbody td') as HTMLElement
      let bg = 'rgba(0, 0, 0, 0)'
      for (let e: HTMLElement | null = cell; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor
        if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break }
      }
      return { bg: lum(bg), text: lum(getComputedStyle(document.querySelector('tbody td:nth-child(2)') as HTMLElement).color), over: document.documentElement.scrollWidth - window.innerWidth }
    })
    expect(m.bg).toBeLessThan(0.3)
    expect(m.text).toBeGreaterThan(0.5)
    expect(m.over).toBeLessThanOrEqual(0)
    await shot(page, 'synthese-sombre')
    await context.close()
  }, 120_000)

  const failWrite = async (status: number, path: string, cell: string, value: string, shown: string) => {
    const before = await get(inst.url, `${path}.md`)
    const { context, page } = await table(`/page/${path.split('/')[0]}/resume`)
    await page.route(`**/api/pages/${path}*`, (route: any) => (route.request().method() === 'PUT' ? route.fulfill({ status, contentType: 'application/json', body: '{}' }) : route.continue()))
    const r = row(page, 'Projet M' + path.charAt(1))
    await r.getByRole('button', { name: `${cell}: Edit` }).click()
    const input = r.getByRole('textbox', { name: cell })
    await input.fill(value)
    const answered = page.waitForResponse((x: any) => x.request().method() === 'PUT' && x.url().includes(`/api/pages/${path}`), { timeout: 15_000 })
    await input.press('Enter')
    await answered
    await page.getByText(shown, { exact: false }).first().waitFor({ timeout: 15_000 })
    expect(await get(inst.url, `${path}.md`)).toBe(before) // nothing written
    // the old value is still the one drawn
    expect(await r.innerText()).toContain('100')
    await shot(page, `synthese-ecriture-${status}`)
    await context.close()
  }

  it('B-synthese-5 ecriture refusee par le serveur: « Write refused » dans la cellule, ancienne valeur gardee, rien d ecrit', async () => {
    await failWrite(403, 'm4/proj', 'Budget', '7777', 'Write refused')
  }, 120_000)

  it('B-synthese-5 conflit de revision: « This page changed. Reload » dans la cellule, ancienne valeur gardee, rien d ecrit', async () => {
    await failWrite(409, 'm5/proj', 'Budget', '8888', 'This page changed. Reload')
  }, 120_000)
})
