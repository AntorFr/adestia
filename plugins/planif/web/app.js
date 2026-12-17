import { createElement as h, useEffect, useRef, useState } from 'react'

const fmt = (iso, locale) =>
  iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '—'

const WORDS = {
  fr: {
    // The manifest's own word, drawn by the shell on the launcher.
    Schedules: 'Planifications',
    'Loading…': 'Chargement…',
    'clock running': 'horloge en marche',
    'done %when': 'terminée %when',
    'expired %when': 'expirée %when',
    'until %when': 'jusqu’au %when',
    suspended: 'suspendue',
    'last %last · next %next': 'dernier %last · prochain %next',
    'Saving…': 'Enregistrement…',
    'This schedule is gone: the list is read again.': 'Cette planification a disparu : la liste est relue.',
    'This schedule changed since you read it: the list is read again.':
      'Cette planification a changé depuis votre lecture : la liste est relue.',
    'This note has no header to change.': 'Cette note n’a pas d’en-tête à modifier.',
    'The change was not saved.': 'Le changement n’a pas été enregistré.',
    '＋ Ask for a new scheduled turn': '＋ Demander une nouvelle planification',
    'clock off': 'horloge coupée',
    active: 'actives',
    invalid: 'invalides',
    'Scheduled turns': 'Planifications',
    'clock off — nothing will run': 'horloge coupée — rien ne tournera',
    'No scheduled note yet.': 'Aucune planification pour l’instant.',
  },
}
/**
 * The raw table, for the SHELL.
 *
 * A plugin's manifest — its tile's name, a field's label, a block's
 * description — is drawn by the shell from declared data, read before a line
 * of this plugin runs. Handing the table over (`words:` in what the factory
 * returns) is how those words reach the reader's language too.
 */
export function table(locale) {
  return WORDS[String(locale ?? '').slice(0, 2)] ?? {}
}

/** The shell mounts this sprite once; plugins share its names, not its code. */
const icon = (name) =>
  h('svg', { className: 'adestia-icon', 'aria-hidden': true, focusable: false }, h('use', { href: `#adestia-i-${name}` }))

// What the core's switch route answers, said to the reader.
const REFUSALS = {
  404: 'This schedule is gone: the list is read again.',
  409: 'This schedule changed since you read it: the list is read again.',
  422: 'This note has no header to change.',
}

const words = (locale) => {
  const said = table(locale)
  return (key, values = {}) => (said[key] ?? key).replace(/%(\w+)/g, (match, name) => values[name] ?? match)
}

export default function view(api) {
  const t = words(api.locale)

  function Planif() {
    const [state, setState] = useState({ loading: true, notes: [], enabled: false })
    // Notes being written, and the sentence a refusal left under each row.
    const [saving, setSaving] = useState({})
    const [refused, setRefused] = useState({})
    // A second click is ignored before React re-renders: the ref answers at once.
    const writing = useRef(new Set())
    // A refusal whose row the reread removed (note gone) has no row to sit
    // under: the screen says it, above the list.
    const [notice, setNotice] = useState(null)
    const noticeRef = useRef(null)
    // The click was somewhere down the list: bring the sentence into view.
    useEffect(() => {
      if (notice) noticeRef.current?.scrollIntoView?.({ block: 'nearest' })
    }, [notice])

    const load = () =>
      api
        .fetch('/api/plugin/planif/notes')
        .then((r) => r.json())
        .then((d) => {
          setState({ loading: false, ...d })
          return d.notes
        })
        .catch((e) => {
          setState({ loading: false, notes: [], enabled: false, error: e.message })
          return null
        })

    useEffect(() => {
      load()
    }, [])

    // The switch is controlled: it only moves once the file says so, so a
    // refusal needs no undo — the position never left the file's.
    async function flip(note, enabled) {
      if (writing.current.has(note.id)) return
      writing.current.add(note.id)
      setSaving((s) => ({ ...s, [note.id]: true }))
      setRefused(({ [note.id]: _, ...rest }) => rest)
      setNotice(null)
      let sentence = null
      let reread = false
      try {
        const response = await api.fetch(`/api/schedule/notes/${encodeURIComponent(note.id)}/enabled`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ enabled, revision: note.revision }),
        })
        if (response.ok) reread = true
        else {
          sentence = REFUSALS[response.status] ?? 'The change was not saved.'
          reread = response.status === 404 || response.status === 409
        }
      } catch {
        sentence = 'The change was not saved.'
      }
      const notes = reread ? await load() : undefined
      writing.current.delete(note.id)
      setSaving(({ [note.id]: _, ...rest }) => rest)
      if (sentence && notes && !notes.some((n) => n.id === note.id)) setNotice(sentence)
      else if (sentence) setRefused((r) => ({ ...r, [note.id]: sentence }))
    }

    if (state.loading) return h('p', { className: 'planif-muted' }, t('Loading…'))
    if (state.error) return h('p', { className: 'planif-problem' }, state.error)

    return h('section', { className: 'planif' }, [
      h('header', { key: 'h', className: 'planif__head' }, [
        h('h2', { key: 't' }, t('Scheduled turns')),
        // The clock's state comes first: a list of notes that will never run
        // looks exactly like a list of notes that will.
        h(
          'span',
          { key: 's', className: state.enabled ? 'planif-on' : 'planif-off' },
          state.enabled ? t('clock running') : t('clock off — nothing will run'),
        ),
      ]),

      notice &&
        h('p', { key: 'notice', ref: noticeRef, className: 'planif__refusal planif__refusal--screen', role: 'status' }, [icon('circle-alert'), t(notice)]),

      state.notes.length === 0
        ? h('p', { key: 'e', className: 'planif-muted' }, t('No scheduled note yet.'))
        : h(
            'ul',
            { key: 'l', className: 'planif__list' },
            state.notes.map((note) =>
              h('li', { key: note.id, className: 'planif__note' }, [
                h('div', { key: 's', className: 'planif__setting' }, [
                  h('strong', { key: 'n', id: `planif-title-${note.id}` }, note.title),
                  !note.done &&
                    !note.expired &&
                    h('span', { key: 'c', className: 'planif__control' }, [
                      // State is never carried by position and colour alone.
                      !note.enabled && h('span', { key: 'd', className: 'planif-off' }, t('suspended')),
                      saving[note.id] && h('span', { key: 'g', className: 'planif-muted', role: 'status' }, t('Saving…')),
                      // Only `enabled:` is written from here; the prompt, the
                      // cadence and the creation stay with the AGENT.
                      h('input', {
                        key: 'i',
                        type: 'checkbox',
                        role: 'switch',
                        className: 'adestia-toggle',
                        'aria-labelledby': `planif-title-${note.id}`,
                        'aria-busy': saving[note.id] ? 'true' : undefined,
                        'aria-describedby': refused[note.id] ? `planif-refusal-${note.id}` : undefined,
                        checked: note.enabled,
                        disabled: Boolean(saving[note.id]),
                        onChange: (event) => flip(note, event.target.checked),
                      }),
                    ]),
                ]),
                h('div', { key: 'r', className: 'planif__row' }, [
                  h('span', { key: 'e', className: 'planif-every' }, note.at ?? note.every ?? '—'),
                  // A mission's whole story, one badge at a time: a deadline
                  // ahead, or how it ended. An expired mission stays visible —
                  // an escalation nobody sees is an escalation that failed.
                  note.done && h('span', { key: 'ok', className: 'planif-on' }, t('done %when', { when: note.done })),
                  note.expired &&
                    h('span', { key: 'x', className: 'planif-problem' }, t('expired %when', { when: note.expired })),
                  note.until &&
                    !note.done &&
                    !note.expired &&
                    h('span', { key: 'u', className: 'planif-every' }, t('until %when', { when: note.until })),
                  note.problem && h('span', { key: 'p', className: 'planif-problem' }, note.problem),
                ]),
                refused[note.id] &&
                  h(
                    'p',
                    { key: 'f', id: `planif-refusal-${note.id}`, className: 'planif__refusal' },
                    [icon('circle-alert'), t(refused[note.id])],
                  ),
                h(
                  'div',
                  { key: 'w', className: 'planif-muted' },
                  t('last %last · next %next', { last: fmt(note.lastRun, api.locale), next: fmt(note.nextRun, api.locale) }),
                ),
                // The prompt itself: a scheduled turn nobody can read is a
                // scheduled turn nobody can predict.
                h('pre', { key: 'b', className: 'planif__body' }, note.body),
              ]),
            ),
          ),

      h(
        'button',
        {
          key: 'new',
          className: 'planif__ask',
          onClick: () => api.ask('Crée une tâche planifiée « … » qui tourne tous les jours et qui : '),
        },
        t('＋ Ask for a new scheduled turn'),
      ),
    ])
  }

  /**
   * What the tile says about what runs on its own.
   *
   * The clock being OFF is the figure that matters most: an instance with
   * eight active notes and a stopped clock does nothing at all, and that is
   * exactly the state somebody needs told rather than discovered a week later.
   */
  async function tileInfo() {
    const response = await api.fetch('/api/plugin/planif/notes')
    if (!response.ok) return undefined
    const { notes, enabled } = await response.json()

    if (!enabled) {
      return { chips: [{ text: t('clock off'), hot: true }] }
    }
    if (notes.length === 0) return undefined

    const active = notes.filter(
      (note) => note.enabled && !note.problem && !note.done && !note.expired,
    ).length
    const broken = notes.filter((note) => note.problem).length
    return {
      chips: [
        { text: `${active} ${t('active')}` },
        ...(broken > 0 ? [{ text: `${broken} ${t('invalid')}`, hot: true }] : []),
      ],
    }
  }

  return { component: Planif, tileInfo, words: table(api.locale) }
}
