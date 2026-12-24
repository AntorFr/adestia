/**
 * The instruction zone, as a screen you can browse.
 *
 * Plain text, deliberately, and this is a design position rather than a corner
 * cut. Pages go through a closed grammar with a validator, because a page is
 * rendered by this product and must stay inside a vocabulary the renderer
 * knows. An instruction is read by a CLI: its frontmatter, its code fences and
 * its exact whitespace are the CLI's business, and normalizing them through a
 * grammar built for something else would quietly rewrite a file whose meaning
 * lives in bytes we do not own. So it is saved exactly as typed.
 *
 * Three things changed the day this stopped being a list beside a box.
 *
 * **A card per instruction, and a field to search them.** The split pane was
 * built for the four files a fresh instance has. A real one has thirty — a
 * driver's own conventions, a folder of skills, whatever somebody asked the
 * agent to write down — and a column of file names is unreadable at thirty
 * and unusable at a hundred.
 *
 * **What the product delivers is SHOWN, and cannot be saved.** It used to be
 * filtered out entirely, which meant the screen answered "what is this agent
 * reading?" with half the truth — on an instance whose behaviour comes mostly
 * from plugin contracts, somebody hunting for the rule that made the agent do
 * something could not find it, because it was not theirs. So it is here, said
 * to be delivered, and drawn without a Save. The server refuses the write in
 * any case: an edit that the next restart throws away is worth refusing twice.
 *
 * **And the cards are GROUPED by when the engine reads them.** Thirty cards
 * in one grid gave a standing brief, a skill nothing has matched yet and a
 * subagent's charter exactly the same weight, when the difference between
 * them is the first thing anybody needs: `CLAUDE.md` is in front of the model
 * on every turn, a skill is not there until a task fits its description. The
 * group headings keep the ENGINE's own words — `skills`, `agents` — because
 * those words are on the folder and in the file the reader is about to open,
 * and a translated heading over an untranslated path is one more thing to
 * reconcile. The line under each heading carries the meaning, and it IS
 * translated.
 *
 * A group with nothing in it does not draw: Codex has skills and no subagent
 * folder, and a heading over an empty list reads as a feature that is broken
 * rather than one this engine does not have. Neither do the headings when
 * only one group has anything — on a fresh instance that is a lone
 * `CLAUDE.md` under a heading repeating the screen's own title.
 */

import { useCallback, useEffect, useState } from 'react'

import { EmptyState, Loading } from './ui/index.js'
import { ReadFailure } from './ui/ReadFailure.js'
import { Catalogues } from './library/Catalogues'
import { ImportSheet } from './library/ImportSheet'
import { componentAddress, type ImportRow } from './library/model'
import { useLook, useOverview } from './library/useLibrary'
import { InstructionEditor } from './instructions/InstructionEditor'
import { InstructionList } from './instructions/InstructionList'
import { NamePrompt } from './instructions/NamePrompt'
import { NEW, seedFor, slug, type InstructionPath, type Kind } from './instructions/model'
import { useInstructionList, useInstructionText } from './instructions/useInstructions'

// The pure helpers keep their old address: callers and tests import them here.
export { label, matches, title } from './instructions/model'

export interface InstructionsProps {
  /** The instruction whose text is open, from the address. */
  readonly open?: string | undefined
  readonly onOpen: (path: string | undefined) => void
  readonly fetchImpl?: typeof fetch
  readonly t?: (key: string) => string
  readonly locale?: string
  /** The E-32 banner is up: every button that writes is disabled. */
  readonly offline?: boolean
  /** Opens a component's page (E-40); by default the address changes. */
  readonly onOpenComponent?: (row: ImportRow) => void
}

/** A folder asked for a new one, and which kind it holds: the name is still to come. */
interface Naming {
  readonly place: InstructionPath
  readonly holds: Kind
}

export function Instructions({
  open,
  onOpen,
  fetchImpl = fetch,
  t = (key) => key,
  locale,
  offline = false,
  onOpenComponent = (row) => {
    location.hash = componentAddress(row.catalogue, row.kind, row.name)
  },
}: InstructionsProps) {
  const { files, places, supported, read, retry, announce } = useInstructionList(fetchImpl, t)
  const library = useOverview(fetchImpl, t, open === undefined)
  const { look, run: runLook, settle } = useLook(fetchImpl, t, library.reload)
  // « La vérification a échoué. » gives way to the previous « Vérifié … » at the next read.
  useEffect(() => settle(), [library.data, settle])
  const [importing, setImporting] = useState(false)
  const [managing, setManaging] = useState(false)
  // E-41 → E-42 for an entry in another repository: the form opens with its address and branch.
  const [prefill, setPrefill] = useState<{ repo: string; ref: string } | undefined>()
  /**
   * A file being written for the first time, and its opening text.
   *
   * Held here rather than fetched: there is nothing on disk to fetch yet, and
   * a 404 on the way in would blank the very seed that makes a new skill a
   * skill instead of an empty box.
   */
  const [seed, setSeed] = useState<{ path: string; text: string } | undefined>()
  const [naming, setNaming] = useState<Naming | undefined>()
  const document_ = useInstructionText(open, seed, useCallback(() => setSeed(undefined), []), fetchImpl, t)

  const start = (path: string, kind: Kind, text = '') => {
    setSeed({ path, text })
    announce(path, kind)
    onOpen(path)
  }

  /** The driver said where a new one goes; inventing it is how a subagent ended up at `agents/x/SKILL.md`. */
  const create = (name: string) => {
    if (!naming) return
    const id = slug(name)
    setNaming(undefined)
    if (!id) return
    const entry = naming.place.entry ?? '<name>/SKILL.md'
    start(`${naming.place.path}/${entry.replace('<name>', id)}`, naming.holds, seedFor(naming.holds, id, name))
  }

  if (!supported) {
    return <EmptyState icon="book-open" text={t('This engine keeps its instructions elsewhere.')} />
  }

  if (open !== undefined) {
    if (document_.read.status === 'loading') return <Loading t={t} />
    if (document_.read.status === 'failed') {
      return (
        <ReadFailure
          message={document_.read.error ?? ''}
          httpStatus={document_.read.httpStatus}
          onRetry={document_.retry}
          t={t}
        />
      )
    }
    return (
      <InstructionEditor
        open={open}
        shown={files?.find((file) => file.path === open)}
        text={document_.text}
        dirty={document_.dirty}
        save={document_.save}
        onEdit={document_.edit}
        onSave={() => void document_.commit()}
        t={t}
      />
    )
  }

  // One read each, drawn together: one loading row until both have answered.
  if (read.status === 'loading' || library.read.status === 'loading') return <Loading t={t} />

  const failure = (one: { error: string | undefined; httpStatus: number | undefined }, onRetry: () => void) => (
    <ReadFailure message={one.error ?? ''} httpStatus={one.httpStatus} onRetry={onRetry} t={t} />
  )

  return (
    <>
      <InstructionList
        files={read.status === 'ready' ? files : undefined}
        imports={library.read.status === 'ready' ? library.data?.imports : undefined}
        {...(read.status === 'failed' ? { filesFailure: failure(read, retry) } : {})}
        {...(library.read.status === 'failed' ? { importsFailure: failure(library.read, library.retry) } : {})}
        places={places}
        locale={locale}
        offline={offline}
        onOpen={onOpen}
        onOpenComponent={onOpenComponent}
        fetchImpl={fetchImpl}
        onStart={(path, kind) => start(path, kind)}
        onCreate={(place, holds) => setNaming({ place, holds })}
        onImport={() => setImporting(true)}
        onCatalogues={() => setManaging(true)}
        checkedAt={library.data?.checkedAt}
        unreachable={library.data?.unreachable ?? 0}
        look={look}
        onLook={() => void runLook()}
        t={t}
      />
      {naming && <NamePrompt question={t(NEW[naming.holds === 'rule' ? 'instruction' : naming.holds].ask)} onName={create} onCancel={() => setNaming(undefined)} t={t} />}
      <ImportSheet
        open={importing}
        onClose={() => setImporting(false)}
        onChanged={() => void library.reload()}
        onManage={() => {
          setImporting(false)
          setManaging(true)
        }}
        onAddRepository={(address, ref) => {
          setImporting(false)
          setPrefill({ repo: address, ref: ref ?? 'main' })
          setManaging(true)
        }}
        fetchImpl={fetchImpl}
        offline={offline}
        t={t}
      />
      <Catalogues
        open={managing}
        prefill={prefill}
        onCancelPrefill={() => {
          setPrefill(undefined)
          setManaging(false)
          setImporting(true)
        }}
        onClose={() => {
          const back = prefill !== undefined
          setPrefill(undefined)
          setManaging(false)
          if (back) setImporting(true)
        }}
        onChanged={() => void library.reload()}
        fetchImpl={fetchImpl}
        offline={offline}
        t={t}
      />
    </>
  )
}
