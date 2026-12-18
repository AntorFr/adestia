/**
 * E-16 after a stop with a held message (P-2 step 4; AD-arret-1 to 3).
 * Both stops — before the first word (`stop-silent`) and in the middle of the
 * answer (`stop-speaking`): a second message is sent while the answer runs,
 * the answer is stopped, and the pictures show (1) the stopped answer with its
 * mark and no error line, the second message still in the thread, (2) the
 * working indicator at the start of the second message's turn.
 *
 * node bench/launch.mjs --engine fake --seed chat-arret-attente
 * BENCH_URL=<printed url> node bench/scenarios/chat-arret-attente.mjs
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { loadPlaywright } from '../lib/playwright.mjs'

export const seed = 'chat-arret-attente'

export default async function scenario() {
  const base = process.env.BENCH_URL
  assert(base, 'BENCH_URL is required (node bench/launch.mjs --engine fake --seed chat-arret-attente)')
  const out = process.env.BENCH_OUT ?? 'bench/shots-chat-arret-attente'
  await mkdir(out, { recursive: true })
  const browser = await loadPlaywright().chromium.launch({ args: ['--no-sandbox'] })
  try {
    for (const theme of ['light', 'dark']) for (const [format, width, height] of [['desk', 1440, 900], ['phone', 390, 844]]) {
      for (const first of ['stop-silent', 'stop-speaking']) {
        const context = await browser.newContext({ viewport: { width, height }, locale: 'en', colorScheme: theme, ...(format === 'phone' ? { hasTouch: true, isMobile: true } : {}) })
        try {
          const page = await context.newPage()
          await page.addInitScript((theme) => localStorage.setItem('adestia.theme', theme), theme)
          await page.goto(base, { waitUntil: 'domcontentloaded' })
          const chat = page.locator('.adestia-chat')
          await chat.waitFor()
          const field = chat.locator('textarea')
          const prefix = `${theme}-${format}-${first}`
          const shoot = async (name) => {
            await page.evaluate(() => document.fonts.ready)
            await chat.screenshot({ path: join(out, `${prefix}-${name}.png`) })
            console.log(`shot ${prefix}-${name}`)
          }
          await field.fill(first)
          await field.press('Enter')
          await chat.locator('.adestia-composer__stop').waitFor()
          if (first === 'stop-speaking') await chat.locator('.adestia-bubble', { hasText: 'Je commence' }).waitFor()
          await field.fill('second message')
          await field.press('Enter')
          await chat.locator('.adestia-bubble--held', { hasText: 'second message' }).waitFor()
          await chat.locator('.adestia-composer__stop').click()
          // The second message's turn starts at once: the indicator, before any word.
          await chat.getByRole('status', { name: 'Working', exact: true }).waitFor()
          await chat.locator('.adestia-bubble--user', { hasText: 'second message' }).waitFor()
          await chat.getByText('Turn interrupted.', { exact: true }).waitFor()
          assert.equal(await chat.locator('.adestia-bubble__error, [role=alert]').count(), 0, 'no error line under the stop')
          assert.equal(await chat.getByText('Claude Code returned an error result', { exact: false }).count(), 0)
          assert.equal(await chat.getByText('Voilà, je reprends', { exact: false }).count(), 0, 'the indicator is shot before the first word')
          await shoot('indicator-after-stop')
          await chat.getByText('Voilà, je reprends', { exact: false }).waitFor({ timeout: 15000 })
          await shoot('second-answer')
        } finally {
          await context.close()
        }
      }
    }
  } finally {
    await browser.close()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await scenario()
