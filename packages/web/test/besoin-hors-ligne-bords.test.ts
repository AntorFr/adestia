/**
 * B-19 / P-16 (4) / E-32, the edge the first browser file leaves: a probe that hangs instead of
 * refusing. Expectation is a literal from docs/systemes/socle.md ("the banner appears when a probe
 * fails: within 5 s if it hangs"). Driven through Chromium against a living bench instance whose
 * answers are bent.
 *
 * A call answering 502/503/504 with a failing probe is not played here: it is proved off screen, in
 * server-reach.test.tsx ("a 502, 503 or 504 on a call with a failing probe says away; the probe
 * answering says back") and hors-ligne-hors-ecran.test.tsx ("reports HTTP %i as down").
 *
 * Needs `npm run build` first and Playwright from the environment (skipped without).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type Browser, type Page, type Instance, launch, newBrowser, open, playwright } from './charte-browser.js'
import { patience } from './patience.js'

const WORDS = 'The server is not responding'
type Route = { request(): { url(): string }; abort(c?: string): Promise<void>; fulfill(o: { status?: number; contentType?: string; body?: string }): Promise<void>; continue(): Promise<void> }
const asRoute = (r: unknown) => r as Route
async function shown(page: Page): Promise<number> {
  return page.evaluate((w: string) => [...document.querySelectorAll('[role="status"]')].filter((e) => (e.textContent ?? '').includes(w)).length, WORDS)
}
async function until(page: Page, ok: (n: number) => boolean, timeout: number): Promise<number> {
  const deadline = Date.now() + timeout
  for (;;) {
    const n = await shown(page)
    if (ok(n) || Date.now() > deadline) return n
    await new Promise((r) => setTimeout(r, 100))
  }
}

describe.skipIf(!playwright)('B-19 · bords du bandeau « le serveur ne répond pas »', () => {
  let browser: Browser
  let inst: Instance
  beforeAll(async () => {
    browser = await newBrowser()
    inst = await launch('config-writable', 'skippy', 'en')
  }, patience(90_000))
  afterAll(async () => {
    await browser?.close()
    await inst?.stop()
  })

  async function ready(route = '/') {
    const o = await open(browser, inst.url, { theme: 'light', size: 'desk', locale: 'en', route })
    await o.page.waitForSelector('.adestia-canvas__body', { timeout: patience(20_000) })
    return o
  }

  it('une sonde qui ne répond jamais compte comme un échec : le bandeau apparaît sous 8 s', async () => {
    const { context, page } = await ready()
    try {
      // The link is down for every call but the probe, which hangs (any answered call would clear the banner).
      await page.route('**/api/**', async (r) => {
        if (asRoute(r).request().url().endsWith('/api/health')) return // never answered: the link hangs
        await asRoute(r).abort('failed')
      })
      // One failing call is not enough: an answer that left before the cut (the home screen's
      // /api/home/brief) puts the probe out, by the product's rule that an answered call clears it.
      // So calls keep failing, about once a second, until the banner is there. A failure while a
      // probe runs changes nothing: the banner can still only come from a probe that hangs.
      const screens = ['/settings/instructions', '/settings/mcp']
      const deadline = Date.now() + patience(8_000)
      let banners = 0
      for (let i = 0; banners !== 1 && Date.now() < deadline; i++) {
        await page.evaluate((hash) => (location.hash = hash), screens[i % 2]!)
        banners = await until(page, (n) => n === 1, Math.min(1_000, deadline - Date.now()))
      }
      expect(banners).toBe(1)
    } finally {
      await context.close()
    }
  }, patience(60_000))
})
