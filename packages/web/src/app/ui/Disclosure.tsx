import { useId, type ReactNode } from 'react'

import { Icon } from '../Icon.js'

export interface DisclosureProps {
  /** « N fichiers que l'agent lit, sans rien à régler ». */
  readonly summary: string
  /** « Afficher » / « Masquer »; absent, `summary` is a free label (« 4 dépendances »). */
  readonly action?: string
  /** After the label: a State pill (« 2 conflits »). */
  readonly badge?: ReactNode
  readonly open: boolean
  readonly onToggle: () => void
  readonly children: ReactNode
}

/**
 * `.adestia-disclosure` (docs/charte.md § 4, Disclosure row): a muted line with a chevron
 * that turns, and the rows it unfolds below it. Closed by default; the children are rows of
 * their own, never inside the button.
 */
export function Disclosure({ summary, action, badge, open, onToggle, children }: DisclosureProps) {
  const id = useId()
  return (
    <div className="adestia-disclosure">
      <button
        type="button"
        className="adestia-disclosure__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <Icon name="chevron-right" />
        <span className="adestia-disclosure__count">{summary}</span>
        {badge}
        {action !== undefined && <span>— {action}</span>}
      </button>
      <div id={id} className="adestia-disclosure__children" hidden={!open}>
        {open ? children : null}
      </div>
    </div>
  )
}
