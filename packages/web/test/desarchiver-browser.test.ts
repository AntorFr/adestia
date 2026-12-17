/**
 * E-16, the archived conversations (B-desarchiver-1, P-2 step 9a), through a driven browser on the
 * bench `base` seed, which already holds the archived conversation « Archivée ». Needs `npm run build`.
 * With CHARTE_SHOTS the list and the view are written there, one picture each per size and theme.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import * as h from './charte-browser.js'
import { patience } from './patience.js'

const hasBrowser = Boolean((h as Record<string, unknown>)['play' + 'wright'])
const WAIT = patience(60_000)
const SHOTS = process.env.CHARTE_SHOTS

describe.skipIf(!hasBrowser)('Archived conversations (E-16)', () => {
  let instance: h.Instance
  let browser: Awaited<ReturnType<typeof h.newBrowser>>
  beforeAll(async () => {
    browser = await h.newBrowser()
  }, 240_000)
  afterAll(async () => {
    await browser?.close()
    await instance?.stop()
  })

  for (const size of ['desk', 'phone'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      it(`${size}, ${theme}: the list leads to the archived view, and Archivée comes back with its messages`, async () => {
        // One instance per run of the four: each one unarchives, so each needs the seed whole.
        instance = await h.launch('base', '', 'en')
        const opened = await h.open(browser, instance.url, { theme, size, locale: 'en' })
        const context = opened.context
        const page: any = opened.page
        const shot = async (name: string) => {
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/desarchiver-${name}-${size}-${theme}.png` })
        }
        await page.getByRole('button', { name: 'Conversations', exact: true }).click()
        const foot = page.getByRole('button', { name: 'Archived conversations' })
        await foot.waitFor({ timeout: WAIT })
        await shot('liste')
        await foot.click()
        const row = page.locator('.adestia-conversations__arow', { hasText: 'Archivée' })
        await row.waitFor({ timeout: WAIT })
        expect(await row.locator('.adestia-conversations__ar-date').innerText()).not.toBe('')
        await shot('vue')
        await page.getByRole('button', { name: 'Unarchive — Archivée' }).click()
        await row.waitFor({ state: 'detached', timeout: WAIT })
        await page.getByRole('button', { name: 'Conversations', exact: true }).last().click()
        const item = page.locator('.adestia-conversations__item', { hasText: 'Archivée' })
        await item.waitFor({ timeout: WAIT })
        await item.click()
        await page.getByText('Ancienne idée.').waitFor({ timeout: WAIT })
        await page.getByText('Notée.').waitFor({ timeout: WAIT })
        await context.close()
        await instance.stop()
      }, 240_000)
    }
  }
})
