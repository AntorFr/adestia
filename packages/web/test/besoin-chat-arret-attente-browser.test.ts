/**
 * E-16 after a stop with a message held, and the working indicator at the start of a chained or
 * reopened turn (P-2 step 4), seen from the need through a driven browser on the bench instance
 * (`bench/launch.mjs --engine fake --seed chat-arret-attente`; the scripted engine throws after its
 * stopped result, as the real Claude engine does; the turn of a message starting with `second` is
 * silent for 6 s). Expectations come from the fiche (« Livre — » and its exit criterion),
 * docs/systemes/chat.md P-2 step 4 and docs/systemes/chat.md E-16, never from the components.
 *
 * The effect (what is filed, when the stream answers) is proved at the door in
 * besoin-chat-arret-attente-porte.test.ts; here, what the user sees. Playwright and Chromium come
 * from the environment; without them the file is skipped. Needs `npm run build` first.
 * `CHAT_SHOTS=<dir>` writes one capture per scenario.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Instance, awaitShell, launch, newBrowser, playwright } from './charte-browser.js'
import { patience } from './patience.js'

const SHOTS = process.env.CHAT_SHOTS
const WAIT = patience(60_000)
const ENGINE_ERROR = 'Claude Code returned an error result'
vi.setConfig({ testTimeout: patience(120_000) })

type BrowserOf = Awaited<ReturnType<typeof newBrowser>>

const LOCALES = {
  en: { browser: 'en-US', mark: 'Turn interrupted.', working: 'Working' },
  fr: { browser: 'fr-FR', mark: 'Tour interrompu.', working: 'En cours' },
} as const

describe.skipIf(!playwright)('E-16 — arrêt avec un message en attente, indicateur au début du tour (P-2 étape 4)', () => {
  const instances: Partial<Record<keyof typeof LOCALES, Instance>> = {}
  let browser: BrowserOf
  beforeAll(async () => {
    browser = await newBrowser()
    for (const locale of ['en', 'fr'] as const) instances[locale] = await launch('chat-arret-attente', '', locale)
  }, patience(240_000))
  afterAll(async () => {
    await browser?.close()
    for (const instance of Object.values(instances)) await instance?.stop()
  })

  async function visit(locale: keyof typeof LOCALES, hash = '/', tabs?: string) {
    const base = instances[locale]!.url
    const context: any = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: LOCALES[locale].browser, ignoreHTTPSErrors: true })
    const page: any = await context.newPage()
    await page.addInitScript((arg: { tabs: string | undefined }) => {
      localStorage.setItem('adestia.theme', 'light')
      if (arg.tabs) localStorage.setItem('adestia.tabs', JSON.stringify({ open: [arg.tabs], active: arg.tabs }))
    }, { tabs })
    await page.goto(`${base}/#${hash}`, { waitUntil: 'domcontentloaded' })
    await awaitShell(page, base, hash)
    return { context, page }
  }

  const shot = async (page: any, name: string) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
  }
  const say = async (page: any, text: string) => {
    const field = page.locator('.adestia-chat textarea')
    await field.fill(text)
    await field.press('Enter')
  }
  const visible = (page: any, selector: string) => page.waitForSelector(selector, { state: 'visible', timeout: WAIT })

  for (const locale of ['en', 'fr'] as const)
    for (const first of ['stop-silent', 'stop-speaking'] as const)
      it(`${locale} · ${first} : le second message reste visible, la réponse arrêtée porte « ${LOCALES[locale].mark} » sans erreur, l’indicateur est là avant le premier mot du second tour`, async () => {
        const { mark, working } = LOCALES[locale]
        const { context, page } = await visit(locale)
        try {
          await say(page, first)
          await visible(page, '.adestia-composer__stop')
          if (first === 'stop-speaking') await visible(page, '.adestia-chat :text("Je commence par regarder")')
          await say(page, 'second message')
          await visible(page, '.adestia-bubble--held:has-text("second message")')
          await page.locator('.adestia-composer__stop').click()

          // The stopped answer is settled when its mark shows; the second turn is then in its 6 s of silence.
          await visible(page, `.adestia-chat :text-is("${mark}")`)
          await visible(page, `.adestia-chat [role=status][aria-label="${working}"]`)
          await visible(page, '.adestia-bubble--user:has-text("second message")')
          expect(await page.locator('.adestia-bubble--held:has-text("second message")').count()).toBe(0) // an ordinary message now
          expect(await page.locator('.adestia-chat :text("Voilà, je reprends")').count()).toBe(0) // before its first word
          expect(await page.locator('.adestia-chat [role=alert], .adestia-bubble__error').count()).toBe(0)
          expect(await page.locator(`.adestia-chat :text("${ENGINE_ERROR}")`).count()).toBe(0)
          expect(await page.locator(`.adestia-chat :text-is("${mark}")`).count()).toBe(1)
          await shot(page, `arret-${locale}-${first}-indicateur`)

          // Then the second turn answers, and the thread keeps everything.
          await visible(page, '.adestia-chat :text("Voilà, je reprends")')
          expect(await page.locator('.adestia-bubble--user:has-text("second message")').count()).toBe(1)
          expect(await page.locator(`.adestia-chat :text-is("${mark}")`).count()).toBe(1)
          if (first === 'stop-speaking') expect(await page.locator('.adestia-chat :text("Je commence par regarder")').count()).toBe(1)
          await shot(page, `arret-${locale}-${first}-reponse`)
        } finally {
          await context.close()
        }
      })

  it('en · une conversation rouverte sur un tour qui n’a encore rien dit : l’indicateur est à l’écran avant son premier mot', async () => {
    const base = instances.en!.url
    const id = ((await (await fetch(`${base}/api/conversations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json()) as { id: string }).id
    // Launched by hand, as another tab would: the browser under test never saw it start.
    const abort = new AbortController()
    const posted = fetch(`${base}/api/turn`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'second reouverture', conversationId: id }), signal: abort.signal }).catch(() => undefined)
    const { context, page } = await visit('en', '/', id)
    try {
      await visible(page, '.adestia-chat [role=status][aria-label="Working"]')
      expect(await page.locator('.adestia-chat :text("Voilà, je reprends")').count()).toBe(0)
      await shot(page, 'arret-reouverture-indicateur')
    } finally {
      abort.abort()
      await posted
      await context.close()
    }
  })

  it('en · sans arrêt, un message envoyé pendant un tour : l’indicateur est à l’écran dès le début du tour enchaîné', async () => {
    const { context, page } = await visit('en')
    try {
      await say(page, 'second un') // a turn silent for 6 s, ended by itself with one word
      await visible(page, '.adestia-composer__stop')
      await say(page, 'second deux')
      await visible(page, '.adestia-bubble--held:has-text("second deux")')
      // The first turn ends on its own; the held message's turn starts, silent for 6 s.
      await visible(page, '.adestia-bubble--user:not(.adestia-bubble--held):has-text("second deux")')
      await visible(page, '.adestia-chat [role=status][aria-label="Working"]')
      expect(await page.locator('.adestia-chat :text("Voilà, je reprends")').count()).toBe(1) // the first answer only
      await shot(page, 'arret-sans-arret-indicateur')
    } finally {
      await context.close()
    }
  })
})
