/** A row of E-41: one button that opens the detail, and beside it the action (a button cannot sit inside a button). */

import type { ReactNode } from 'react'

import { Icon } from '../Icon.js'
import { Button } from '../ui/index.js'
import { KIND_ICON, KIND_WORD, countsLine, firstBlock, loneRuleReason, reasonText, shownKind, type Offer } from './model.js'

export interface PickRowProps {
  readonly offer: Offer
  readonly busy: boolean
  readonly offline: boolean
  readonly onOpen: () => void
  readonly onImport: () => void
  readonly t: (key: string) => string
  /** Under the row: what failed. */
  readonly children?: ReactNode
}

export function PickRow({ offer, busy, offline, onOpen, onImport, t, children }: PickRowProps) {
  const kind = shownKind(offer.kind, offer.members)
  const counts = offer.kind === 'instruction' ? '' : countsLine(offer.counts, t)
  const reason = loneRuleReason(offer)
  const meta = [t(KIND_WORD[kind] ?? kind), counts].filter((part) => part !== '').join(' · ')
  return (
    <li className="adestia-pick">
      <button type="button" className="adestia-pick__open" onClick={onOpen}>
        <Icon name={KIND_ICON[kind] ?? 'package'} />
        <span className="adestia-pick__text">
          <span className="adestia-pick__name">{offer.name}</span>
          {offer.description !== '' && <span className="adestia-pick__line">{offer.description}</span>}
          <span className="adestia-pick__meta">{meta}</span>
          {reason !== undefined && (
            <span className="adestia-pick__line adestia-member--muted">
              <Icon name="circle-slash" /> {reasonText(reason, t)}
            </span>
          )}
        </span>
      </button>
      <span className="adestia-pick__action">
        {offer.imported ? (
          <span className="adestia-pick__done">
            <Icon name="check" />
            {t('Imported')}
          </span>
        ) : (
          <Button variant="accent" small icon="download" busy={busy} disabled={offline || busy || firstBlock(offer) !== undefined} onClick={onImport}>
            {busy ? t('Importing…') : t('Import')}
          </Button>
        )}
      </span>
      {children}
    </li>
  )
}
