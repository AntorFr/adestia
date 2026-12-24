/** A row of E-42: the address, how many imported components come from it, its setting, **Retirer**. */

import { Icon } from '../Icon.js'
import { Button, Notice } from '../ui/index.js'
import type { CatalogueData } from './model.js'

export interface CatalogueRowProps {
  readonly catalogue: CatalogueData
  /** The components imported from it, by name. */
  readonly used: readonly string[]
  readonly offline: boolean
  readonly busy: boolean
  /** The server refused its removal: the components that hold it. */
  readonly refusal: readonly string[] | undefined
  readonly onAutoUpdate: (on: boolean) => void
  readonly onRemove: () => void
  readonly t: (key: string) => string
}

export function CatalogueRow({ catalogue, used, offline, busy, refusal, onAutoUpdate, onRemove, t }: CatalogueRowProps) {
  const count = used.length
  return (
    <li className="adestia-catrow">
      <div className="adestia-catrow__text">
        <p className="adestia-catrow__addr">{catalogue.repo}</p>
        <p className="adestia-catrow__count">
          <Icon name="git-branch" />
          {catalogue.ref}
          {' · '}
          {count === 1 ? t('1 imported component comes from it') : t('%n imported components come from it').replace('%n', String(count))}
        </p>
        <p className="adestia-catrow__setting" id={`catrow-${catalogue.id}`}>
          {catalogue.autoUpdate ? t('Updates installed by themselves') : t('Updates flagged, installed when you choose')}
        </p>
        {catalogue.reachable === false && (
          <p className="adestia-catrow__unreachable" role="status">
            <Icon name="triangle-alert" />
            <span>
              {t('Cannot reach the repository')}
              {catalogue.reason ? ` — ${catalogue.reason}` : ''}
            </span>
          </p>
        )}
      </div>
      <div className="adestia-catrow__actions">
        <input
          type="checkbox"
          role="switch"
          className="adestia-toggle"
          checked={catalogue.autoUpdate}
          disabled={offline || busy}
          aria-labelledby={`catrow-${catalogue.id}`}
          onChange={(event) => onAutoUpdate(event.target.checked)}
        />
        <Button small disabled={offline || busy} onClick={onRemove}>
          {t('Take out')}
        </Button>
      </div>
      {refusal !== undefined && (
        <div className="adestia-catrow__refusal">
          <Notice text={t('Imported components come from it: %l. Remove them first.').replace('%l', refusal.join(', '))} />
        </div>
      )}
    </li>
  )
}
