/**
 * The Planif switch (E-23, P-12 points 5 and 6; adestia-planif-interrupteur) against its need: a switch on
 * each open schedule note that writes only the `enabled:` line of the note, through
 * `POST /api/schedule/notes/<id>/enabled`; a note gone or changed since it was read is not overwritten;
 * the clock never starts a suspended note; the switch is seen on every row, flipped by keyboard, and its
 * position read again after a reload.
 *
 *   npm run build && node --test bench/tests/planif-interrupteur-besoin.test.mjs
 *
 * Playwright and Chromium come from the environment. Pictures land in `bench/shots-besoin/` (ignored by git).
 * Every expected byte below is written by hand from docs/systemes/plugins.md and docs/systemes/plugins/ecrans.md, never read back
 * from what the product wrote. The sentences the refusals use are not fixed by the need: a refusal is
 * checked as a non-empty line linked to the switch by `aria-describedby`.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadPlaywright } from '../lib/playwright.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const shots = join(root, 'bench/shots-besoin')
const { chromium } = loadPlaywright()

/** The seed's notes, as the files are written (bytes). */
const ORIGINAL = {
  'int-explicite': '---\ntitle: Interrupteur explicite\nevery: 2h\nenabled: true\nowner: Léa\n---\n\nPrompt un.\nDeux lignes.\n',
  'int-absente': '---\ntitle: Interrupteur sans ligne\nevery: 2h\nowner: Léa\n---\n\nPrompt deux.',
  'int-suspendue': '---\ntitle: Interrupteur éteinte\nevery: 2h\nenabled: false\n---\n\nPrompt trois.\n',
  'int-crlf': '---\r\ntitle: Interrupteur CRLF\r\nevery: 1d\r\nenabled: true\r\n---\r\n\r\nPrompt quatre.\r\nSuite.\r\n',
  'int-crlf-absente': '---\r\ntitle: Interrupteur CRLF sans ligne\r\nevery: 1d\r\n---\r\n\r\nPrompt cinq.\r\n',
  'int-sans-entete': 'Juste un prompt, sans en-tête.\n',
  'int-close': '---\ntitle: Interrupteur mission close\nevery: 1d\ndone: 2026-01-01\n---\n\nFini.\n',
  'int-expiree': '---\ntitle: Interrupteur mission expirée\nevery: 1d\nuntil: 2026-01-01\nexpired: 2026-01-02\n---\n\nExpirée.\n',
  'int-invalide': '---\ntitle: Interrupteur invalide\nevery: 5m\n---\n\nTrop rapide.\n',
}
const TITLES = {
  'int-explicite': 'Interrupteur explicite',
  'int-absente': 'Interrupteur sans ligne',
  'int-suspendue': 'Interrupteur éteinte',
  'int-crlf': 'Interrupteur CRLF',
  'int-crlf-absente': 'Interrupteur CRLF sans ligne',
  'int-sans-entete': 'int-sans-entete',
  'int-close': 'Interrupteur mission close',
  'int-expiree': 'Interrupteur mission expirée',
  'int-invalide': 'Interrupteur invalide',
}
/** What each note becomes when written `enabled: false` (or `true` for the suspended one). */
const FLIPPED = {
  'int-explicite': '---\ntitle: Interrupteur explicite\nevery: 2h\nenabled: false\nowner: Léa\n---\n\nPrompt un.\nDeux lignes.\n',
  'int-absente': '---\ntitle: Interrupteur sans ligne\nevery: 2h\nowner: Léa\nenabled: false\n---\n\nPrompt deux.',
  'int-suspendue': '---\ntitle: Interrupteur éteinte\nevery: 2h\nenabled: true\n---\n\nPrompt trois.\n',
  'int-crlf': '---\r\ntitle: Interrupteur CRLF\r\nevery: 1d\r\nenabled: false\r\n---\r\n\r\nPrompt quatre.\r\nSuite.\r\n',
  'int-crlf-absente': '---\r\ntitle: Interrupteur CRLF sans ligne\r\nevery: 1d\r\nenabled: false\r\n---\r\n\r\nPrompt cinq.\r\n',
  'int-invalide': '---\ntitle: Interrupteur invalide\nevery: 5m\nenabled: false\n---\n\nTrop rapide.\n',
}

function startInstance(seed, locale) {
  return new Promise(async (resolveStart, reject) => {
    const data = await mkdtemp(join(tmpdir(), 'besoin-planif-'))
    const child = spawn('node', ['bench/launch.mjs', '--engine', 'fake', '--seed', seed, '--locale', locale, '--data', data], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`instance did not start:\n${log}`)) }, 120_000)
    child.stdout.on('data', (chunk) => {
      log += chunk
      const match = /^listening on (http:\/\/\S+)$/m.exec(log)
      if (match) {
        clearTimeout(timer)
        resolveStart({
          url: match[1],
          dir: join(data, 'workspace', 'planif'),
          state: join(data, 'data', 'schedule-state.json'),
          stop: () => new Promise((done) => { child.once('exit', done); child.kill('SIGTERM') }).then(() => rm(data, { recursive: true, force: true })),
        })
      }
    })
    child.stderr.on('data', (chunk) => { log += chunk })
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`instance exited ${code}:\n${log}`)) })
  })
}

const sha = (text) => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')
const read = (instance, id) => readFileSync(join(instance.dir, `${id}.md`), 'utf8')
const write = (instance, id, text) => writeFile(join(instance.dir, `${id}.md`), text)
const listed = async (instance) => (await (await fetch(`${instance.url}/api/plugin/planif/notes`)).json()).notes
const noteOf = async (instance, id) => (await listed(instance)).find((n) => n.id === id)
async function post(instance, id, enabled, revision) {
  const res = await fetch(`${instance.url}/api/schedule/notes/${id}/enabled`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled, revision }),
  })
  return { status: res.status, body: await res.json().catch(() => null) }
}

// ── The route, and the clock ────────────────────────────────────────────────────────────────────
describe('B-P12 · the switch writes only `enabled:`, through the core (no browser)', () => {
  let instance
  let clockBefore
  let clockHour
  before(async () => {
    instance = await startInstance('besoin-planif-interrupteur', 'en')
    // Three notes due one minute ago (`at:`), each last run an hour ago: the clock's next tick runs the active ones.
    const due = new Date(Date.now() - 60_000)
    const at = `${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`
    for (const id of ['clk-temoin', 'clk-suspendue', 'clk-reactivee']) await write(instance, id, `---\ntitle: Horloge ${id}\nat: ${at}\n---\n\nPrompt ${id}.\n`)
    const hourAgo = Date.now() - 3_600_000
    await writeFile(instance.state, JSON.stringify({ lastRun: { 'clk-temoin': hourAgo, 'clk-suspendue': hourAgo, 'clk-reactivee': hourAgo } }) + '\n')
    // The clock's first tick comes 30 s after boot: flip now. `clk-suspendue` is suspended for good,
    // `clk-reactivee` is suspended then resumed, `clk-temoin` is left alone.
    const rev = async (id) => (await noteOf(instance, id)).revision
    assert.equal((await post(instance, 'clk-suspendue', false, await rev('clk-suspendue'))).status, 200)
    assert.equal((await post(instance, 'clk-reactivee', false, await rev('clk-reactivee'))).status, 200)
    assert.equal((await post(instance, 'clk-reactivee', true, await rev('clk-reactivee'))).status, 200)
    clockBefore = JSON.parse(readFileSync(instance.state, 'utf8')).lastRun
  })
  after(() => instance?.stop())

  for (const id of ['int-explicite', 'int-absente', 'int-suspendue', 'int-crlf', 'int-crlf-absente', 'int-invalide']) {
    test(`${id}: the flip changes that one line and nothing else, and the flip back restores the note`, async () => {
      assert.equal(read(instance, id), ORIGINAL[id])
      const goes = id === 'int-suspendue' // the suspended one is resumed first
      const first = await post(instance, id, goes, (await noteOf(instance, id)).revision)
      assert.equal(first.status, 200)
      assert.equal(first.body.enabled, goes)
      assert.equal(read(instance, id), FLIPPED[id])
      // the answer carries the revision of the bytes now on disk, which the next flip accepts
      assert.equal(first.body.revision, sha(FLIPPED[id]))
      const back = await post(instance, id, !goes, first.body.revision)
      assert.equal(back.status, 200)
      if (id === 'int-suspendue') assert.equal(read(instance, id), ORIGINAL[id])
      else if (id === 'int-explicite' || id === 'int-crlf') assert.equal(read(instance, id), ORIGINAL[id])
      else assert.match(read(instance, id), /enabled: true\r?\n/) // a line added by the first flip stays, now true
      assert.equal((await noteOf(instance, id)).enabled, !goes)
    })
  }

  test('a listing shows the new state at once: a note flipped to false is listed disabled', async () => {
    const id = 'int-explicite'
    const res = await post(instance, id, false, (await noteOf(instance, id)).revision)
    assert.equal(res.status, 200)
    assert.equal((await noteOf(instance, id)).enabled, false)
    assert.equal((await post(instance, id, true, res.body.revision)).status, 200)
  })

  test('a note changed since it was read is not overwritten: 409, the file keeps the other writer\'s bytes', async () => {
    const id = 'int-crlf'
    const stale = (await noteOf(instance, id)).revision
    const theirs = ORIGINAL[id].replace('Suite.', 'Suite, modifiée à la main.')
    await write(instance, id, theirs)
    const res = await post(instance, id, false, stale)
    assert.equal(res.status, 409)
    assert.equal(read(instance, id), theirs)
    // with the current revision the flip goes through
    assert.equal((await post(instance, id, false, (await noteOf(instance, id)).revision)).status, 200)
    assert.equal(read(instance, id), theirs.replace('enabled: true', 'enabled: false'))
  })

  test('a note gone since it was read is not recreated: 404', async () => {
    const id = 'int-crlf-absente'
    const revision = (await noteOf(instance, id)).revision
    await unlink(join(instance.dir, `${id}.md`))
    const res = await post(instance, id, false, revision)
    assert.equal(res.status, 404)
    assert.equal(existsSync(join(instance.dir, `${id}.md`)), false)
  })

  test('a note with no header is refused 422 and no header is created', async () => {
    const id = 'int-sans-entete'
    const res = await post(instance, id, false, (await noteOf(instance, id)).revision)
    assert.equal(res.status, 422)
    assert.equal(read(instance, id), ORIGINAL[id])
  })

  for (const id of ['int-close', 'int-expiree']) {
    test(`${id}: a closed note is refused 422 and left byte for byte`, async () => {
      const res = await post(instance, id, false, (await noteOf(instance, id)).revision)
      assert.equal(res.status, 422)
      assert.equal(read(instance, id), ORIGINAL[id])
    })
  }

  test('an id that is not a plain stem is refused 400 and writes nothing', async () => {
    const res = await post(instance, 'a%20b', false, sha('x'))
    assert.equal(res.status, 400)
  })

  test('the clock starts the active notes and never the suspended one; a note resumed runs again', async () => {
    const deadline = Date.now() + 120_000
    let after
    while (Date.now() < deadline) {
      after = JSON.parse(readFileSync(instance.state, 'utf8')).lastRun
      if (after['clk-temoin'] !== clockBefore['clk-temoin']) break
      await new Promise((r) => setTimeout(r, 2000))
    }
    assert.notEqual(after['clk-temoin'], clockBefore['clk-temoin'], 'the clock ran the untouched note (control)')
    assert.notEqual(after['clk-reactivee'], clockBefore['clk-reactivee'], 'the resumed note ran')
    assert.equal(after['clk-suspendue'], clockBefore['clk-suspendue'], 'the suspended note did not run')
  })
})

// ── The screen ────────────────────────────────────────────────────────────────────────────────
for (const locale of ['en', 'fr']) {
  describe(`E-23 · Planif screen (${locale})`, () => {
    const suspended = locale === 'en' ? /suspended/i : /suspendue/i
    let instance, browser, page
    const row = (id) => page.locator('li.planif__note').filter({ has: page.locator(`#planif-title-${id}`) })
    const sw = (id) => page.getByRole('switch', { name: TITLES[id], exact: true })
    const isPost = (r) => r.request().method() === 'POST' && /\/api\/schedule\/notes\/[^/]+\/enabled$/.test(r.url())
    const open = async (target = page) => {
      await target.goto('about:blank')
      await target.goto(`${instance.url}/#/planif`)
      await target.locator('li.planif__note').first().waitFor({ state: 'visible', timeout: 20_000 })
    }
    const shot = async (name) => { await mkdir(shots, { recursive: true }); await page.screenshot({ path: join(shots, `planif-interrupteur-${locale}-${name}.png`) }) }
    const described = async (id) => {
      const ref = await sw(id).getAttribute('aria-describedby')
      assert.ok(ref, 'the switch is linked to the refusal line by aria-describedby')
      const text = (await page.locator(`#${ref.split(' ')[0]}`).innerText()).trim()
      assert.ok(text.length > 0, 'the refusal line says something')
      return text
    }

    before(async () => {
      instance = await startInstance('besoin-planif-interrupteur', locale)
      browser = await chromium.launch()
      page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale })
      await open()
    })
    after(async () => { await browser?.close(); await instance?.stop() })

    test('every open note has a switch named by its title, set from the file; a closed note has none', async () => {
      assert.equal(await sw('int-explicite').isChecked(), true)
      assert.equal(await sw('int-absente').isChecked(), true)
      assert.equal(await sw('int-suspendue').isChecked(), false)
      assert.equal(await sw('int-invalide').count(), 1, 'an invalid note keeps its switch')
      assert.equal(await sw('int-crlf').count(), 1)
      assert.equal(await page.getByRole('switch', { name: TITLES['int-close'], exact: true }).count(), 0)
      assert.equal(await page.getByRole('switch', { name: TITLES['int-expiree'], exact: true }).count(), 0)
      // state is never carried by position alone: the word sits beside a suspended note, not beside an active one
      assert.match(await row('int-suspendue').innerText(), suspended)
      assert.doesNotMatch(await row('int-explicite').innerText(), suspended)
      await shot('liste')
    })

    test('the « ask to suspend / resume » buttons are gone', async () => {
      const asks = page.getByRole('button', { name: /ask to (suspend|resume)|demander la (suspension|reprise)/i })
      assert.equal(await asks.count(), 0)
      if (locale === 'en') assert.ok((await page.getByRole('button', { name: /new scheduled turn/i }).count()) >= 1, 'the « new » button stays')
    })

    test('keyboard: Tab reaches the switch, Space flips it, the file and the row follow, a reload reads it back', async () => {
      const id = 'int-explicite'
      await page.locator('body').click({ position: { x: 5, y: 5 } })
      let reached = false
      for (let i = 0; i < 120 && !reached; i++) {
        await page.keyboard.press('Tab')
        reached = await page.evaluate((title) => document.activeElement?.getAttribute('role') === 'switch' && document.activeElement.closest('li')?.innerText.includes(title), TITLES[id])
      }
      assert.ok(reached, 'Tab reaches the switch of the note')
      const answered = page.waitForResponse(isPost)
      await page.keyboard.press('Space')
      assert.equal((await answered).status(), 200)
      await page.waitForFunction((t) => [...document.querySelectorAll('li.planif__note')].find((li) => li.innerText.includes(t))?.querySelector('input[role=switch]')?.checked === false && !document.querySelector('input[aria-busy=true]'), TITLES[id])
      assert.equal(read(instance, id), FLIPPED[id])
      assert.match(await row(id).innerText(), suspended)
      await open()
      assert.equal(await sw(id).isChecked(), false, 'after a reload the position is read from the file')
      await shot('apres-rechargement')
      const back = page.waitForResponse(isPost)
      await sw(id).click()
      assert.equal((await back).status(), 200)
      await page.waitForFunction((t) => [...document.querySelectorAll('li.planif__note')].find((li) => li.innerText.includes(t))?.querySelector('input[role=switch]')?.checked === true, TITLES[id])
      assert.equal(read(instance, id), ORIGINAL[id])
    })

    test('a suspended note resumes from its switch and the line says true', async () => {
      const id = 'int-suspendue'
      const answered = page.waitForResponse(isPost)
      await sw(id).click()
      assert.equal((await answered).status(), 200)
      await page.waitForFunction((t) => [...document.querySelectorAll('li.planif__note')].find((li) => li.innerText.includes(t))?.querySelector('input[role=switch]')?.checked === true, TITLES[id])
      assert.equal(read(instance, id), FLIPPED[id])
      assert.doesNotMatch(await row(id).innerText(), suspended)
    })

    test('while the write is in flight the switch is disabled and busy, and a second click writes nothing more', async () => {
      const id = 'int-absente'
      let posts = 0
      let release
      const held = new Promise((r) => { release = r })
      await page.route(/\/api\/schedule\/notes\/[^/]+\/enabled$/, async (route) => { posts++; await held; await route.continue() })
      await sw(id).click()
      await page.waitForFunction((t) => [...document.querySelectorAll('li.planif__note')].find((li) => li.innerText.includes(t))?.querySelector('input[role=switch]')?.disabled === true, TITLES[id])
      assert.equal(await sw(id).getAttribute('aria-busy'), 'true')
      await sw(id).click({ force: true }).catch(() => undefined)
      const answered = page.waitForResponse(isPost)
      release()
      assert.equal((await answered).status(), 200)
      await page.unroute(/\/api\/schedule\/notes\/[^/]+\/enabled$/)
      await page.waitForFunction((t) => !document.querySelector('input[aria-busy=true]'), TITLES[id])
      assert.equal(posts, 1)
      assert.equal(read(instance, id), FLIPPED[id])
      assert.equal(await sw(id).isChecked(), false)
    })

    test('a note changed on disk since it was read: the switch returns to its place, a line says why, the file is not overwritten, the list is read again', async () => {
      const id = 'int-crlf'
      const theirs = ORIGINAL[id].replace('Suite.', 'Suite, autre main.')
      await write(instance, id, theirs)
      const answered = page.waitForResponse(isPost)
      await sw(id).click()
      const status = (await answered).status()
      assert.equal(status, 409)
      assert.equal(read(instance, id), theirs)
      await page.waitForFunction((t) => !document.querySelector('input[aria-busy=true]') && [...document.querySelectorAll('li.planif__note')].find((li) => li.innerText.includes(t))?.querySelector('input[role=switch]')?.checked === true, TITLES[id])
      await described(id)
      await shot('refus-modifiee')
      // the list was read again: the next flip carries the new revision and goes through
      const again = page.waitForResponse(isPost)
      await sw(id).click()
      assert.equal((await again).status(), 200)
      assert.equal(read(instance, id), theirs.replace('enabled: true', 'enabled: false'))
    })

    test('a note gone since it was read is not recreated and leaves the list', async () => {
      const id = 'int-crlf-absente'
      await open() // a fresh read: the note is on the screen when its file goes
      await unlink(join(instance.dir, `${id}.md`))
      const answered = page.waitForResponse(isPost)
      await sw(id).click()
      assert.equal((await answered).status(), 404)
      await page.locator(`#planif-title-${id}`).waitFor({ state: 'detached', timeout: 10_000 })
      assert.equal(existsSync(join(instance.dir, `${id}.md`)), false)
    })

    test('a note with no header keeps its switch; the core refuses, the switch returns, the line is shown, no header is created', async () => {
      const id = 'int-sans-entete'
      const before = await sw(id).isChecked()
      const answered = page.waitForResponse(isPost)
      await sw(id).click()
      assert.equal((await answered).status(), 422)
      await page.waitForFunction((t) => !document.querySelector('input[aria-busy=true]'), id)
      assert.equal(await sw(id).isChecked(), before)
      await described(id)
      assert.equal(read(instance, id), ORIGINAL[id])
      await shot('refus-sans-entete')
    })

    test('phone, 390 px: a switch on every open row, rows at least 44 px, nothing overflows sideways', async () => {
      const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, locale })
      try {
        await open(phone)
        for (const id of ['int-explicite', 'int-absente', 'int-suspendue', 'int-crlf', 'int-invalide']) {
          const control = phone.getByRole('switch', { name: TITLES[id], exact: true })
          await control.scrollIntoViewIfNeeded()
          assert.equal(await control.isVisible(), true, `${id} shows its switch`)
          const box = await control.locator('xpath=ancestor::*[contains(@class,"planif__setting")][1]').boundingBox()
          assert.ok(box.height >= 44, `${id}: the row is ${box.height}px high`)
        }
        assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no horizontal scroll')
        await phone.screenshot({ path: join(shots, `planif-interrupteur-${locale}-telephone.png`) })
      } finally { await phone.close() }
    })

    test('dark theme: the switches are drawn on every open row', async () => {
      const dark = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale, colorScheme: 'dark' })
      try {
        await open(dark)
        assert.ok((await dark.getByRole('switch').count()) >= 5)
        await dark.screenshot({ path: join(shots, `planif-interrupteur-${locale}-sombre.png`) })
      } finally { await dark.close() }
    })
  })
}

describe('E-23 · with the clock off, the switch still writes and the head line stays', () => {
  let instance, browser, page
  before(async () => {
    instance = await startInstance('besoin-planif-interrupteur-horloge-eteinte', 'en')
    browser = await chromium.launch()
    page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en' })
  })
  after(async () => { await browser?.close(); await instance?.stop() })

  test('« clock off — nothing will run » is shown and the switch writes the note', async () => {
    await page.goto(`${instance.url}/#/planif`)
    await page.locator('li.planif__note').first().waitFor({ state: 'visible', timeout: 20_000 })
    assert.match(await page.locator('section.planif').innerText(), /clock off — nothing will run/)
    const answered = page.waitForResponse((r) => r.request().method() === 'POST' && /\/enabled$/.test(r.url()))
    await page.getByRole('switch', { name: TITLES['int-explicite'], exact: true }).click()
    assert.equal((await answered).status(), 200)
    assert.equal(read(instance, 'int-explicite'), FLIPPED['int-explicite'])
    assert.match(await page.locator('section.planif').innerText(), /clock off — nothing will run/)
  })
})
