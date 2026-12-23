import { useRef, useState, type KeyboardEvent } from 'react'

import { Icon } from '../Icon.js'
import type { IconName } from '../icons.js'
import { Button } from './Button.js'
import { Popover } from './Popover.js'

export type ActionMenuItem =
  | {
      readonly key: string
      readonly label: string
      readonly icon?: IconName
      readonly disabled?: boolean
      /** The menu stays open after the gesture: what the item starts is said in the menu (« Vérification… »). */
      readonly keepOpen?: boolean
      readonly onSelect: () => void
    }
  /** A line that says something and does nothing (« Vérifié il y a 2 h »). */
  | { readonly key: string; readonly status: string }
  | { readonly key: string; readonly separator: true }

export interface ActionMenuProps {
  /** The trigger's accessible name, also the menu's. */
  readonly label: string
  readonly items: readonly ActionMenuItem[]
}

/**
 * `.adestia-menu` (docs/charte.md § 4, Action menu): the Popover's panel holding a
 * `role="menu"` list, opened by an `ellipsis` ghost button. Arrow keys move between
 * the items, Home and End go to the ends, Enter and Space activate and close, Escape
 * closes and gives focus back to the trigger.
 */
export function ActionMenu({ label, items }: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const buttons = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]

  const onKey = (event: KeyboardEvent) => {
    const all = buttons()
    if (all.length === 0) return
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    const to = (index: number) => {
      event.preventDefault()
      all[(index + all.length) % all.length]?.focus()
    }
    if (event.key === 'ArrowDown') to(at + 1)
    else if (event.key === 'ArrowUp') to(at < 0 ? -1 : at - 1)
    else if (event.key === 'Home') to(0)
    else if (event.key === 'End') to(-1)
  }

  return (
    <span className="adestia-menu-host" ref={host}>
      <Button
        variant="ghost"
        icon="ellipsis"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      <Popover anchor={host} open={open} onClose={() => setOpen(false)} label={label} className="adestia-menu">
        <div ref={list} role="menu" aria-label={label} className="adestia-menu__list" onKeyDown={onKey}>
          {items.map((item) => {
            if ('separator' in item) return <hr key={item.key} className="adestia-menu__sep" />
            if ('status' in item) {
              return (
                <p key={item.key} role="note" className="adestia-menu__status">
                  {item.status}
                </p>
              )
            }
            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                className="adestia-menu__item"
                disabled={item.disabled}
                onClick={() => {
                  if (item.keepOpen !== true) setOpen(false)
                  item.onSelect()
                }}
              >
                {item.icon ? <Icon name={item.icon} /> : null}
                {item.label}
              </button>
            )
          })}
        </div>
      </Popover>
    </span>
  )
}
