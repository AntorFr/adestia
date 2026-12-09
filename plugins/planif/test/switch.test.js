/** E-23 Planif: one switch per open row, written through the core's route, read back from the file. */
import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { mount, settle } from '../../test/mount.js'
import view from '../web/app.js'

const base = () => [
  { id: 'a', title: 'Fini', enabled: false, done: '2026-09-01', every: 'daily', body: 'p', revision: 'ra' },
  { id: 'b', title: 'Perdu', enabled: false, expired: '2026-09-02', every: 'daily', body: 'p', revision: 'rb' },
  { id: 'c', title: 'Pause', enabled: false, every: 'daily', body: 'p', revision: 'rc' },
  { id: 'd', title: 'Actif', enabled: true, every: 'daily', body: 'p', revision: 'rd' },
  { id: 'e', title: 'Cassé', enabled: true, every: 'daily', body: 'p', revision: 're', problem: 'every illisible' },
]

/** A fake core: GET lists the file, POST answers `status` (or writes when 200). */
function core({ status = 200, clock = true, hold } = {}) {
  const server = { notes: base(), gets: 0, posts: [] }
  const api = {
    id: 'planif', locale: 'fr',
    ask() {}, compose() {}, trail() {},
    async fetch(url, init) {
      if (init?.method === 'POST') {
        server.posts.push({ url, body: JSON.parse(init.body) })
        if (hold) await hold
        if (status === 200) {
          const n = server.notes.find((x) => url.includes(`/notes/${x.id}/`))
          n.enabled = JSON.parse(init.body).enabled
          n.revision += '+'
        }
        return { ok: status === 200, status, json: async () => ({}) }
      }
      server.gets += 1
      const notes = JSON.parse(JSON.stringify(server.notes))
      return { ok: true, status: 200, json: async () => ({ enabled: clock, notes }) }
    },
  }
  return { server, api }
}
const sw = (document, title) =>
  [...document.querySelectorAll('input[role=switch]')].find(
    (i) => document.getElementById(i.getAttribute('aria-labelledby'))?.textContent === title,
  )

test('E-23 an open row has a switch named by its title; a closed row has none', async () => {
  const { api } = core()
  const { document, root } = await mount(view, api, '#/planif')
  assert.equal(document.querySelectorAll('input[role=switch]').length, 3)
  for (const t of ['Pause', 'Actif', 'Cassé']) {
    const i = sw(document, t)
    assert.ok(i, t)
    assert.equal(i.type, 'checkbox')
    assert.ok(i.classList.contains('adestia-toggle'))
  }
  assert.equal(sw(document, 'Fini'), undefined)
  assert.equal(sw(document, 'Perdu'), undefined)
  assert.equal(sw(document, 'Pause').checked, false)
  assert.equal(sw(document, 'Actif').checked, true)
  assert.match(sw(document, 'Pause').closest('li').textContent, /suspendue/)
  assert.doesNotMatch(sw(document, 'Actif').closest('li').textContent, /suspendue/)
  root.unmount()
})

test('E-23 the ask buttons are gone, the new-planification button stays', async () => {
  const { api } = core()
  const { document, root } = await mount(view, api, '#/planif')
  const labels = [...document.querySelectorAll('button')].map((b) => b.textContent)
  assert.ok(!labels.some((l) => /Demander la (reprise|suspension)/.test(l)), labels.join('|'))
  assert.ok(labels.includes('＋ Demander une nouvelle planification'), labels.join('|'))
  root.unmount()
})

test('E-23 flipping writes enabled: false with the revision read, and the position survives a reload', async () => {
  const { api, server } = core()
  const { document, root } = await mount(view, api, '#/planif')
  sw(document, 'Actif').click()
  await settle()
  assert.deepEqual(server.posts, [
    { url: '/api/schedule/notes/d/enabled', body: { enabled: false, revision: 'rd' } },
  ])
  assert.equal(sw(document, 'Actif').checked, false)
  assert.match(sw(document, 'Actif').closest('li').textContent, /suspendue/)
  root.unmount()
  const again = await mount(view, api, '#/planif')
  assert.equal(sw(again.document, 'Actif').checked, false)
  again.root.unmount()
})

test('E-23 resuming writes enabled: true', async () => {
  const { api, server } = core()
  const { document, root } = await mount(view, api, '#/planif')
  sw(document, 'Pause').click()
  await settle()
  assert.deepEqual(server.posts[0].body, { enabled: true, revision: 'rc' })
  assert.equal(sw(document, 'Pause').checked, true)
  root.unmount()
})

test('E-23 while saving: disabled, aria-busy, a second click is ignored', async () => {
  let release
  const hold = new Promise((r) => { release = r })
  const { api, server } = core({ hold })
  const { document, root } = await mount(view, api, '#/planif')
  const i = sw(document, 'Actif')
  i.click()
  await settle()
  assert.equal(sw(document, 'Actif').disabled, true)
  assert.equal(sw(document, 'Actif').getAttribute('aria-busy'), 'true')
  sw(document, 'Actif').click()
  await settle()
  assert.equal(server.posts.length, 1)
  release()
  await settle()
  assert.equal(sw(document, 'Actif').disabled, false)
  assert.equal(sw(document, 'Actif').getAttribute('aria-busy'), null)
  assert.equal(server.posts.length, 1)
  root.unmount()
})

for (const [status, phrase, rereads] of [
  [409, 'changé depuis votre lecture', true],
  [404, 'a disparu', true],
  [422, 'pas d’en-tête', false],
  [500, 'pas été enregistré', false],
]) {
  test(`E-23 refusal ${status}: position kept, phrase under the row with circle-alert and aria-describedby`, async () => {
    const { api, server } = core({ status })
    const { document, root } = await mount(view, api, '#/planif')
    const gets = server.gets
    sw(document, 'Actif').click()
    await settle()
    const i = sw(document, 'Actif')
    assert.equal(i.checked, true, 'back to the previous position')
    assert.equal(i.disabled, false)
    const line = document.getElementById(i.getAttribute('aria-describedby'))
    assert.ok(line, 'aria-describedby points at the line')
    assert.ok(line.textContent.includes(phrase), line.textContent)
    assert.match(line.querySelector('use').getAttribute('href'), /circle-alert$/)
    assert.ok(line.closest('li') === i.closest('li'))
    assert.equal(server.gets > gets, rereads)
    root.unmount()
  })
}

test('E-23 an invalid note keeps its switch and its problem sentence', async () => {
  const { api } = core()
  const { document, root } = await mount(view, api, '#/planif')
  const li = sw(document, 'Cassé').closest('li')
  assert.match(li.textContent, /every illisible/)
  root.unmount()
})

test('E-23 clock off: the switch still writes, the head line stays', async () => {
  const { api, server } = core({ clock: false })
  const { document, root } = await mount(view, api, '#/planif')
  assert.match(document.body.textContent, /horloge coupée/)
  sw(document, 'Actif').click()
  await settle()
  assert.equal(server.posts.length, 1)
  assert.equal(sw(document, 'Actif').checked, false)
  root.unmount()
})

test('E-23 the switch is a real checkbox: Space on the focused input flips it', async () => {
  const { api, server } = core()
  const { document, root } = await mount(view, api, '#/planif')
  const i = sw(document, 'Pause')
  assert.equal(i.tabIndex, 0)
  assert.notEqual(i.getAttribute('tabindex'), '-1')
  i.focus()
  assert.equal(document.activeElement, i)
  i.click() // what Space does on a focused checkbox
  await settle()
  assert.equal(server.posts.length, 1)
  root.unmount()
})

for (const [locale, phrase] of [
  ['fr', 'Cette planification a disparu : la liste est relue.'],
  ['en', 'This schedule is gone: the list is read again.'],
]) {
  test(`E-23 gone note (${locale}): the row leaves with the reread, the screen says why above the list`, async () => {
    const { api, server } = core({ status: 404 })
    api.locale = locale
    const post = api.fetch
    api.fetch = async (url, init) => {
      if (init?.method === 'POST') server.notes = server.notes.filter((n) => !url.includes(`/notes/${n.id}/`))
      return post(url, init)
    }
    const { document, root } = await mount(view, api, '#/planif')
    sw(document, 'Actif').click()
    await settle()
    assert.equal(sw(document, 'Actif'), undefined, 'row is gone after the reread')
    const line = [...document.querySelectorAll('[role=status]')].find((p) => p.textContent.includes(phrase))
    assert.ok(line, document.body.textContent)
    assert.match(line.querySelector('use').getAttribute('href'), /circle-alert$/)
    assert.ok(!line.closest('li'), 'not inside a row')
    root.unmount()
  })
}
