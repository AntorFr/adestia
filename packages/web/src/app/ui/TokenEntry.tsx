import { useId, useState, type KeyboardEvent } from 'react'

import { Icon } from '../Icon.js'

export interface TokenEntryProps {
  readonly values: readonly string[]
  readonly onChange: (values: readonly string[]) => void
  /** The accessible name of the input. */
  readonly label: string
  readonly t: (key: string) => string
  readonly disabled?: boolean
  /** A reason from outside (an empty list), shown under the field with the entry's own. */
  readonly error?: string | undefined
}

/**
 * `.adestia-tokens` (docs/charte.md § 4, E-synthese-2): an input that turns Enter or a comma
 * into a removable token; Backspace on an empty input removes the last; a duplicate or a `|`
 * is refused with its reason under the field. What is typed and not confirmed is taken on blur.
 */
export function TokenEntry({ values, onChange, label, t, disabled, error }: TokenEntryProps) {
  const [draft, setDraft] = useState('')
  const [refusal, setRefusal] = useState<string>()
  const errorId = useId()

  const take = (raw: string): boolean => {
    const word = raw.trim()
    if (word === '') {
      setRefusal(undefined)
      return true
    }
    if (word.includes('|')) {
      setRefusal(t('« | » cannot be used here'))
      return false
    }
    if (values.includes(word)) {
      setRefusal(t('Already in the list'))
      return false
    }
    setRefusal(undefined)
    onChange([...values, word])
    return true
  }

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (take(draft)) setDraft('')
    } else if (event.key === 'Backspace' && draft === '' && values.length > 0) {
      onChange(values.slice(0, -1))
    }
  }

  const shown = refusal ?? error
  return (
    <div className="adestia-tokens">
      <div className="adestia-tokens__box">
        {values.map((value) => (
          <span key={value} className="adestia-tokens__token" title={value}>
            <span className="adestia-tokens__text">{value}</span>
            <button
              type="button"
              className="adestia-tokens__remove"
              aria-label={`${t('Remove')}: ${value}`}
              disabled={disabled}
              onClick={() => onChange(values.filter((one) => one !== value))}
            >
              <Icon name="x" />
            </button>
          </span>
        ))}
        <input
          className="adestia-tokens__input"
          type="text"
          aria-label={label}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? errorId : undefined}
          value={draft}
          disabled={disabled}
          onChange={(event) => {
            const text = event.currentTarget.value
            // A pasted or typed comma closes the token before it.
            if (text.includes(',')) {
              const parts = text.split(',')
              const rest = parts.pop() ?? ''
              const next: string[] = []
              for (const part of parts) {
                const word = part.trim()
                if (word !== '' && !word.includes('|') && ![...values, ...next].includes(word)) next.push(word)
              }
              if (next.length > 0) onChange([...values, ...next])
              setDraft(rest)
              return
            }
            setDraft(text)
          }}
          onKeyDown={onKey}
          onBlur={() => { if (take(draft)) setDraft('') }}
        />
      </div>
      {shown ? <p id={errorId} className="adestia-field__error"><Icon name="circle-alert" />{shown}</p> : null}
    </div>
  )
}
