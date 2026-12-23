/**
 * Verification of B-entete-1 (P-21 step 4c; E-3 header) from the need alone, through a driven
 * browser on the bench instance (seed `verif-entete-section`). Expectations come from the fiche's
 * « Livre » and docs/systemes/pages.md B-entete-1: 14rem title, cut between words, buttons under the
 * title when the header is too narrow, icons only under 40rem of HEADER width (not the window's),
 * same order and accessible names, read-only folder without buttons.
 * Needs `npm run build`; skipped without Playwright.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, VIEWPORTS, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

vi.setConfig({ testTimeout: patience(90_000) })
type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

const NAMES = {
  en: ['Folder settings', 'New from template', 'Rename'],
  fr: ['Réglages du dossier', 'Nouveau depuis un modèle', 'Renommer'],
} as const

/** Measures the E-3 header in the page: widths, rows, word breaks, visible button texts. */
const measure = () => {
  const header = document.querySelector('.adestia-chead') as HTMLElement
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const title = header.querySelector('.adestia-chead__title') as HTMLElement
  const block = title.parentElement as HTMLElement
  const h = header.getBoundingClientRect()
  const t = title.getBoundingClientRect()
  const b = block.getBoundingClientRect()
  // a word of the title is split when its character rects sit on two lines
  const split: string[] = []
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    for (const m of n.data.matchAll(/\S+/g)) {
      const r = document.createRange()
      r.setStart(n, m.index!)
      r.setEnd(n, m.index! + m[0].length)
      const tops = new Set([...r.getClientRects()].map((q) => Math.round(q.top)))
      if (tops.size > 1) split.push(m[0])
    }
  }
  const buttons = [...header.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().width > 0) as HTMLElement[]
  return {
    rem,
    header: h.width,
    headerLeft: h.left,
    headerRight: h.right,
    headerBottom: h.bottom,
    titleWidth: t.width,
    blockWidth: b.width,
    blockBottom: b.bottom,
    blockTop: b.top,
    split,
    win: window.innerWidth,
    buttons: buttons.map((x) => {
      const r = x.getBoundingClientRect()
      return { name: x.getAttribute('aria-label') ?? x.getAttribute('title') ?? x.textContent ?? '', text: x.innerText.trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right }
    }),
  }
}

for (const locale of ['fr', 'en'] as const) {
  describe.skipIf(!playwright)(`B-entete-1 E-3 section header (${locale})`, () => {
    let instance: Instance
    let browser: BrowserOf
    beforeAll(async () => {
      instance = await launch('verif-entete-section', 'skippy', locale)
      browser = await newBrowser()
    }, 180_000)
    afterAll(async () => {
      await browser?.close()
      await instance?.stop()
    })

    const visit = async (route: string, width: number) => {
      // the window is sized before the page opens, so the shell lays itself out at that width
      const size = width < 900 ? 'phone' : 'desk'
      const viewport = VIEWPORTS[size].viewport as { width: number }
      const before = viewport.width
      viewport.width = width
      try {
        return (await open(browser, instance.url, { theme: 'light', size, locale, route })) as any
      } finally {
        viewport.width = before
      }
    }

    for (const width of [320, 480, 640, 900, 1400]) {
      it(`${width}px window: title keeps 14rem, never splits a short word, buttons ordered and reachable, fold follows the header width`, async () => {
        // red if the title shrinks to the remainder, breaks anywhere, or the fold reads the window
        const { context, page } = await visit('/section/ateliers', width)
        await page.getByRole('button', { name: NAMES[locale][2], exact: true }).first().waitFor({ timeout: patience(20_000) })
        await page.waitForTimeout(400)
        if (process.env.VERIF_SHOTS) await page.screenshot({ path: `${process.env.VERIF_SHOTS}/entete-${locale}-${width}.png` })
        const m = await page.evaluate(measure)
        if (process.env.VERIF_SHOTS) console.log('M', width, JSON.stringify(m))
        expect(m.header, 'the header fits the window').toBeLessThanOrEqual(m.win + 1)
        expect(m.split, 'words cut in the middle').toEqual([])
        expect(m.blockWidth).toBeGreaterThanOrEqual(14 * m.rem - 1)
        expect(m.buttons.length).toBe(4)
        const names = m.buttons.map((b: any) => b.name)
        expect(names[0]).toBe(NAMES[locale][0])
        expect(names[1]).toBe(NAMES[locale][1])
        expect(names[3]).toBe(NAMES[locale][2])
        expect(names[2].length).toBeGreaterThan(0)
        // order: reading order, row then column
        for (let i = 1; i < 4; i++) {
          const a = m.buttons[i - 1], b = m.buttons[i]
          expect(b.top > a.bottom - 2 || b.left >= a.right - 1, `button ${i} after ${i - 1}`).toBe(true)
        }
        for (const b of m.buttons) {
          expect(b.left).toBeGreaterThanOrEqual(m.headerLeft - 1)
          expect(b.right).toBeLessThanOrEqual(m.headerRight + 1)
        }
        // when the buttons are not beside the title block they are under it, not above
        const under = m.buttons[0].top >= m.blockBottom - 2
        const beside = m.buttons.every((b: any) => b.top < m.blockBottom && b.bottom > m.blockTop)
        expect(under || beside, 'buttons beside or under the title block').toBe(true)
        if (under) expect(m.headerRight - Math.max(...m.buttons.map((b: any) => b.right))).toBeLessThanOrEqual(40)
        // fold by the header's own width: words above 40rem, icons only below
        const labelled = [m.buttons[0], m.buttons[1], m.buttons[3]]
        if (m.header >= 40 * m.rem + 1) for (const b of labelled) expect(b.text.length, `${b.name} keeps its word at header ${m.header}`).toBeGreaterThan(0)
        if (m.header <= 40 * m.rem - 1) for (const b of labelled) expect(b.text, `${b.name} is an icon at header ${m.header}`).toBe('')
        await context.close()
      })
    }

    it('a window under 820px whose header is above 40rem keeps the words; a wide window with a narrow header folds', async () => {
      // red if the fold still reads the 820px window
      const small = await visit('/section/ateliers', 760)
      await small.page.getByRole('button', { name: NAMES[locale][2], exact: true }).first().waitFor({ timeout: patience(20_000) })
      await small.page.waitForTimeout(400)
      const a = await small.page.evaluate(measure)
      await small.context.close()
      expect(a.header, 'a 760px window under 820 gives a header above 40rem').toBeGreaterThan(40 * a.rem + 1)
      for (const i of [0, 1, 3]) expect(a.buttons[i].text.length, `button ${i} keeps its word`).toBeGreaterThan(0)
      // the same page at a width where the header is narrow whatever the window: phone
      const phone = await visit('/section/ateliers', 390)
      await phone.page.getByRole('button', { name: NAMES[locale][2], exact: true }).first().waitFor({ timeout: patience(20_000) })
      const p = await phone.page.evaluate(measure)
      await phone.context.close()
      expect(p.header).toBeLessThan(40 * p.rem)
      expect(p.buttons[3].text).toBe('')
    })

    it('a read-only folder has no buttons and its header is the title block alone, no empty line under it', async () => {
      // red if an empty controls row is kept or buttons drawn without write access
      const { context, page } = await visit('/section/lecture', 480)
      await page.locator('.adestia-chead__title').first().waitFor({ timeout: patience(20_000) })
      await page.waitForTimeout(800)
      const m = await page.evaluate(measure)
      expect(m.buttons.length).toBe(0)
      expect(m.headerBottom - m.blockBottom).toBeLessThanOrEqual(32)
      expect(m.split).toEqual([])
      await context.close()
    })

    it('the settings screen, which shares the header without buttons, has none', async () => {
      // red if the modifier leaks onto screens that have no controls
      const { context, page } = await visit('/settings', 900)
      await page.locator('.adestia-chead').first().waitFor({ timeout: patience(20_000) })
      expect(await page.locator('.adestia-chead--actions').count()).toBe(0)
      expect(await page.locator('.adestia-chead button').count()).toBe(0)
      await context.close()
    })
  })
}
