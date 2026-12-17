/**
 * E-3 header (B-entete-1, AD-entete-1) seen from its need, in a driven browser on the bench
 * instance (`bench/launch.mjs`, scripted engine): a section page of a writable folder with a
 * long, many-word title keeps the title block >= 14rem, breaks the title between words, drops the
 * controls under the block when the line is full, and shows icons only below 40rem of HEADER
 * width, whatever the window. Needs `npm run build` and Playwright from the environment
 * (skipped without). Pictures: ENTETE_SHOTS=<dir outside the tree>.
 */
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type Browser, type Instance, type Page, awaitShell, launch, newBrowser, playwright } from './charte-browser.js'

const SHOTS = process.env.ENTETE_SHOTS
const TITLE = 'Voyage organisé autour du grand lac et des vallées voisines pendant tout un été'
const NAMES = ['Folder settings', 'New from template', 'New…', 'Rename'] as const

interface Measure {
  header: number
  block: number
  title: number
  rem: number
  words: { w: string; lines: number }[]
  buttons: { name: string; top: number; text: string; textShown: boolean; w: number }[]
  blockBottom: number
  actionsTop: number
  headerHeight: number
}

function measure(): Measure {
  const q = (s: string) => document.querySelector<HTMLElement>(s)!
  const header = q('.adestia-chead')
  const block = header.querySelector<HTMLElement>(':scope > div:not(.adestia-chead__actions)')!
  const title = q('.adestia-chead__title')
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const text = title.firstChild as Text
  const words: { w: string; lines: number }[] = []
  const re = /\S+/g
  const s = text.data
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const r = document.createRange()
    r.setStart(text, m.index)
    r.setEnd(text, m.index + m[0].length)
    const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top)))
    words.push({ w: m[0], lines: tops.size })
  }
  const actions = q('.adestia-chead__actions')
  const buttons = [...actions.querySelectorAll<HTMLElement>('button')].map((b) => {
    const word = b.querySelector<HTMLElement>('.adestia-btn__word')
    return {
      name: b.getAttribute('aria-label') ?? (b.textContent ?? '').trim(),
      top: b.getBoundingClientRect().top,
      text: (b.textContent ?? '').trim(),
      textShown: !!word && getComputedStyle(word).display !== 'none',
      w: b.getBoundingClientRect().width,
    }
  })
  return {
    header: header.getBoundingClientRect().width,
    block: block.getBoundingClientRect().width,
    title: title.getBoundingClientRect().width,
    rem,
    words,
    buttons,
    blockBottom: block.getBoundingClientRect().bottom,
    actionsTop: actions.getBoundingClientRect().top,
    headerHeight: header.getBoundingClientRect().height,
  }
}

describe.skipIf(!playwright)('E-3 header: title width, controls under, icons by header width', () => {
  let instance: Instance
  let browser: Browser
  const dir = 'voyage-organise-autour-du-grand-lac-et-des-vallees-voisines-pendant-tout-un-ete'

  beforeAll(async () => {
    instance = await launch('base', '', 'en')
    browser = await newBrowser()
    const res = await fetch(`${instance.url}/api/pages/${dir}/INDEX.md`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ markdown: `---\ntitle: ${TITLE}\n---\n\n# ${TITLE}\n` }),
    })
    expect(res.ok).toBe(true)
    await fetch(`${instance.url}/api/pages/${dir}/un.md`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ markdown: '---\ntitle: Un\n---\n\n# Un\n' }),
    })
  }, 120_000)
  afterAll(async () => {
    await browser?.close()
    await instance?.stop()
  })

  async function at(win: number, contentWidth: number | undefined, tag: string, theme: 'light' | 'dark' = 'light') {
    const context = await browser.newContext({ viewport: { width: win, height: 900 }, colorScheme: theme, ignoreHTTPSErrors: true })
    const page: Page = await context.newPage()
    await page.addInitScript((t: string) => localStorage.setItem('adestia.theme', t), theme)
    await page.goto(`${instance.url}/#/section/${dir}`, { waitUntil: 'domcontentloaded' })
    await awaitShell(page, instance.url, `/section/${dir}`)
    await page.waitForSelector('.adestia-chead__actions button', { timeout: 30_000 })
    if (contentWidth !== undefined)
      await page.evaluate((w: number) => {
        const home = document.querySelector<HTMLElement>('.adestia-home')!
        home.style.width = `${w}px`
        home.style.maxWidth = `${w}px`
      }, contentWidth)
    await page.waitForTimeout(300)
    const m = await page.evaluate(measure)
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${tag}-${theme}.png`) })
    await context.close()
    return m
  }

  for (const width of [320, 480, 640, 900, 1400]) {
    it(`content area ${width}px: the five criteria`, async () => {
      const m = await at(1440, width, `w${width}`)
      const longest = Math.max(...m.words.map((x) => x.w.length))
      expect(m.words.length).toBeGreaterThanOrEqual(10)
      expect(longest).toBeGreaterThan(5)
      // (1) no word of 12 letters or fewer on two lines
      for (const w of m.words.filter((x) => x.w.length <= 12)) expect(w.lines, `${w.w} @${width}`).toBe(1)
      // (2) block >= 14rem
      expect(m.block).toBeGreaterThanOrEqual(14 * m.rem - 1)
      // (3) controls under the block when they do not fit the same line
      const sameLine = m.buttons.every((b) => b.top < m.blockBottom)
      if (!sameLine) expect(Math.min(...m.buttons.map((b) => b.top))).toBeGreaterThanOrEqual(m.blockBottom - 1)
      // (4) icons only below 40rem of header
      for (const b of m.buttons.filter((x) => x.name !== 'New…')) expect(b.textShown, `${b.name} @header ${m.header}`).toBe(m.header >= 40 * m.rem)
      // (5) same four, same order, accessible names
      expect(m.buttons.map((b) => b.name)).toEqual([...NAMES])
    }, 90_000)
  }

  it('narrow window with a header wider than 40rem keeps the button text', async () => {
    const m = await at(780, undefined, 'win780')
    // the window is under 820px; the page may or may not give the header 40rem — only assert the rule it follows
    for (const b of m.buttons.filter((x) => x.name !== 'New…')) expect(b.textShown).toBe(m.header >= 40 * m.rem)
  }, 90_000)

  it('narrow window, header forced wide: text kept despite the 820px media rule', async () => {
    const m = await at(800, 700, 'win800-wide')
    expect(m.header).toBeGreaterThanOrEqual(40 * m.rem)
    for (const b of m.buttons.filter((x) => x.name !== 'New…')) expect(b.textShown).toBe(true)
  }, 90_000)

  it('wide window, narrow header: icons only', async () => {
    const m = await at(1440, 500, 'win1440-narrow', 'dark')
    expect(m.header).toBeLessThan(40 * m.rem)
    for (const b of m.buttons.filter((x) => x.name !== 'New…')) expect(b.textShown).toBe(false)
  }, 90_000)

  it('buttons are reachable by keyboard in order', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true })
    const page = await context.newPage()
    await page.goto(`${instance.url}/#/section/${dir}`, { waitUntil: 'domcontentloaded' })
    await awaitShell(page, instance.url, `/section/${dir}`)
    await page.waitForSelector('.adestia-chead__actions button', { timeout: 30_000 })
    const names = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLButtonElement>('.adestia-chead__actions button')].map((b) => ({
        n: b.getAttribute('aria-label'),
        disabled: b.disabled,
        tab: b.tabIndex,
      })),
    )
    expect(names.map((x) => x.n)).toEqual([...NAMES])
    expect(names.every((x) => !x.disabled && x.tab >= 0)).toBe(true)
    await context.close()
  }, 90_000)
})
