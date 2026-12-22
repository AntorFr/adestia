/**
 * A row of E-41 for a marketplace entry that lives in another repository (B-53): greyed,
 * its open zone inert (`aria-disabled`), and as its action either **Ajouter ce dépôt comme
 * catalogue** or, for an address already declared, a plain statement without a button.
 */

import { Icon } from '../Icon.js'
import { Button } from '../ui/index.js'
import type { Elsewhere } from './model.js'

export interface ElsewhereRowProps {
  readonly entry: Elsewhere
  /** The address is already one of the owner's catalogues. */
  readonly declared: boolean
  readonly offline: boolean
  readonly onAdd: () => void
  readonly t: (key: string) => string
}

export function ElsewhereRow({ entry, declared, offline, onAdd, t }: ElsewhereRowProps) {
  const where = (declared ? t('In another repository, already in your catalogues: %a') : t('In another repository: %a')).replace('%a', entry.address)
  return (
    <li className="adestia-pick adestia-pick--elsewhere">
      <div className="adestia-pick__open" aria-disabled="true">
        <Icon name="git-branch" />
        <span className="adestia-pick__text">
          <span className="adestia-pick__name">{entry.name}</span>
          {entry.description !== '' && <span className="adestia-pick__line">{entry.description}</span>}
          <span className="adestia-pick__meta">{where}</span>
        </span>
      </div>
      {!declared && (
        <span className="adestia-pick__action">
          <Button small icon="plus" disabled={offline} onClick={onAdd}>
            {t('Add this repository as a catalogue')}
          </Button>
        </span>
      )}
    </li>
  )
}
