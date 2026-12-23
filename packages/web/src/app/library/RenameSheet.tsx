/**
 * « Renommer votre agent <nom> »: the shared name sheet in rename mode, opened from E-41's
 * name-taken notice. Under the field it says which of the owner's other files still quote the
 * name — the server never rewrites them (AD-compagnons-3) — and the server does the renaming.
 */

import { jsonInit, requestJson } from '../request.js'
import { slug } from '../instructions/model.js'
import { Loading, NameSheet, Notice, type NameRefusal } from '../ui/index.js'
import { useRequest } from '../useRequest.js'

interface Mention {
  readonly path: string
  readonly line: number
  readonly excerpt: string
}

export interface RenameSheetProps {
  /** What the owner's file is. */
  readonly kind: 'agent' | 'skill' | 'rule'
  readonly name: string
  /** The path the instruction routes take (a skill: its `SKILL.md`). */
  readonly path: string
  /** Called with the name the server gave, once it renamed. */
  readonly onRenamed: (name: string) => void
  readonly onCancel: () => void
  readonly fetchImpl?: typeof fetch
  readonly offline?: boolean
  readonly t: (key: string) => string
}

const SHOWN = 20
const route = (path: string, tail: string) =>
  `/api/instructions/${path.split('/').map(encodeURIComponent).join('/')}/${tail}`

function Mentions({ kind, found, t }: { readonly kind: 'agent' | 'skill' | 'rule'; readonly found: { readonly mentions: readonly Mention[]; readonly total: number }; readonly t: (key: string) => string }) {
  const first = found.mentions[0]
  if (first === undefined) return <p className="adestia-rename__none">{t('None of your other files names it.')}</p>
  const files = found.mentions.slice(0, SHOWN).map((mention) => mention.path)
  const more = found.total - files.length
  const list = more > 0 ? `${files.join(', ')} ${t('and %n others').replace('%n', String(more))}` : files.join(', ')
  const verb = found.total === 1 ? t('names it') : t('name it')
  const after = t(kind === 'agent' ? 'After the rename, this text will mean the imported agent.' : kind === 'rule' ? 'After the rename, this text will mean the imported rule.' : 'After the rename, this text will mean the imported skill.')
  return (
    <Notice
      text={`${list} ${verb} : « ${first.excerpt} » ${after} ${t('Change the name there if it is yours you mean.')}`}
    />
  )
}

export function RenameSheet({ kind, name, path, onRenamed, onCancel, fetchImpl = fetch, offline = false, t }: RenameSheetProps) {
  const read = useRequest<{ mentions: readonly Mention[]; total: number }>(fetchImpl, route(path, 'mentions'), { t })

  const below =
    read.status === 'loading' ? (
      <Loading t={t} />
    ) : read.status === 'failed' || read.data === undefined ? (
      <p className="adestia-rename__failed" role="alert">{t('Could not read your files.')}</p>
    ) : (
      <Mentions kind={kind} found={read.data} t={t} />
    )

  async function submit(typed: string): Promise<NameRefusal | undefined> {
    const wanted = slug(typed)
    if (wanted === '') return { message: t('A name is required.') }
    const result = await requestJson<{ name?: string }>(fetchImpl, route(path, 'rename'), jsonInit('POST', { name: wanted }), t)
    if (result.ok) {
      onRenamed(result.data?.name ?? wanted)
      return undefined
    }
    if (result.status === 409 && result.error === 'name-taken') return { message: t('This name is already taken.') }
    return { message: result.status === 0 ? t('The server is not responding') : result.error }
  }

  return (
    <NameSheet
      title={t(kind === 'agent' ? 'Rename your agent %n' : kind === 'rule' ? 'Rename your rule %n' : 'Rename your skill %n').replace('%n', name)}
      question={t('New name')}
      placeholder={t('for example: %n-pages').replace('%n', name)}
      submitLabel={t('Rename')}
      selectOnOpen
      emptyMessage={t('A name is required.')}
      disabled={offline}
      below={below}
      onSubmit={submit}
      onCancel={onCancel}
      t={t}
    />
  )
}
