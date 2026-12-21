import { useRef, useEffect, useState, type FormEvent, type ReactNode } from 'react'

import { Button } from './Button.js'
import { Field } from './Field.js'
import { Sheet } from './Sheet.js'

/** Why a name was refused: already used, or the write itself failed. */
export type NameRefusal =
  | 'taken'
  | 'failed'
  /** A refusal said in words under the field; `retry` re-labels the button, `close` swaps it for Close (it cannot succeed). */
  | { readonly message: string; readonly then?: 'retry' | 'close' }

export interface NameSheetProps {
  readonly title: string
  readonly question: string
  /** The verb on the confirming button: Create, Rename. */
  readonly submitLabel: string
  readonly initial?: string
  /** Plain text above the field (rename: where the folder stays). */
  readonly context?: string
  /** Rename mode: the field takes focus on open with its text selected, the button wears the pencil. */
  readonly selectOnOpen?: boolean
  /** The field's placeholder. */
  readonly placeholder?: string
  /** Under the field: what the name touches (rename: the files that quote it). */
  readonly below?: ReactNode
  /** When set, an empty name is sent to be refused with this sentence under the field, instead of the button waiting. */
  readonly emptyMessage?: string
  /** The button is inert (offline): the reason is said elsewhere. */
  readonly disabled?: boolean
  /** Whether the typed name can be sent; absent means any non-empty one. */
  readonly accepts?: (name: string) => boolean
  /** Does the work (the sheet makes no network call itself); a refusal keeps the sheet open under the field. */
  readonly onSubmit: (name: string) => NameRefusal | undefined | Promise<NameRefusal | undefined>
  readonly onCancel: () => void
  readonly t: (key: string) => string
}

/**
 * One field in a small sheet (docs/charte.md § 4, name sheet): the confirm button waits
 * for a non-empty name, Enter confirms, Escape and Cancel close. A refusal shows under
 * the field with the alert icon; the typed name stays.
 */
export function NameSheet({ title, question, submitLabel, initial = '', context, selectOnOpen, placeholder, below, emptyMessage, disabled = false, accepts, onSubmit, onCancel, t }: NameSheetProps) {
  const [name, setName] = useState(initial)
  const [refusal, setRefusal] = useState<NameRefusal | undefined>()
  const [busy, setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  // The sheet's focus scope runs first and lands on the field (`data-autofocus`); the selection follows.
  useEffect(() => { if (selectOnOpen) field.current?.select() }, [selectOnOpen])
  const sendable = emptyMessage !== undefined || (name.trim() !== '' && (accepts ? accepts(name) : true))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!sendable || busy || disabled) return
    if (emptyMessage !== undefined && name.trim() === '') {
      setRefusal({ message: emptyMessage })
      return
    }
    setBusy(true)
    try {
      setRefusal(await onSubmit(name))
    } catch {
      setRefusal('failed')
    } finally {
      setBusy(false)
    }
  }
  const error =
    refusal === 'taken'
      ? t('name already taken')
      : refusal === 'failed'
        ? t('Could not write the name. Try again.')
        : refusal?.message
  const then = typeof refusal === 'object' ? refusal.then : undefined
  return (
    <Sheet
      open
      title={title}
      onClose={onCancel}
      t={t}
      className="adestia-nameprompt"
      footer={
        <>
          <Button onClick={onCancel}>{t('Cancel')}</Button>
          {then === 'close' ? (
            <Button variant="accent" onClick={onCancel}>{t('Close')}</Button>
          ) : (
            <Button
              variant="accent"
              icon={selectOnOpen ? 'pencil' : 'plus'}
              type="submit"
              form="adestia-nameprompt"
              disabled={!sendable || busy || disabled}
              busy={busy}
            >
              {then === 'retry' ? t('Retry') : submitLabel}
            </Button>
          )}
        </>
      }
    >
      <form id="adestia-nameprompt" onSubmit={(event) => void submit(event)}>
        {context ? <p className="adestia-nameprompt__context">{context}</p> : null}
        <Field label={question} {...(error ? { error } : {})}>
          <input
            className="adestia-input"
            ref={field}
            value={name}
            readOnly={busy}
            {...(placeholder ? { placeholder } : {})}
            {...(selectOnOpen ? { 'data-autofocus': '' } : {})}
            autoComplete="off"
            onChange={(event) => { setName(event.target.value); setRefusal(undefined) }}
          />
        </Field>
        {below}
      </form>
    </Sheet>
  )
}
