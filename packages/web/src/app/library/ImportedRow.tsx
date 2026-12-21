/** A row of « Importés »: one per imported component, a filecard with its pill and counts. */

import { Icon } from '../Icon.js'
import { KIND_ICON, countsLine, pillOf, rowCounts, shownKind, type ImportRow } from './model.js'
import { KindChip, Pill } from './Pill.js'

export interface ImportedRowProps {
  readonly row: ImportRow
  readonly onOpen: (row: ImportRow) => void
  readonly t: (key: string) => string
}

export function ImportedRow({ row, onOpen, t }: ImportedRowProps) {
  const counts = countsLine(rowCounts(row), t)
  const kind = shownKind(row.kind, row.lock)
  return (
    <li>
      <button type="button" className="adestia-filecard adestia-filecard--imported" onClick={() => onOpen(row)}>
        <span className="adestia-filecard__head">
          <Icon name={KIND_ICON[kind] ?? 'package'} />
          <span className="adestia-filecard__name">{row.name}</span>
          <Pill pill={pillOf(row)} t={t} />
        </span>
        {row.description !== '' && <span className="adestia-filecard__about">{row.description}</span>}
        {counts !== '' && <span className="adestia-filecard__counts">{counts}</span>}
        <span className="adestia-filecard__foot">
          <KindChip kind={kind} t={t} />
          <span className="adestia-filecard__source">{row.catalogue}</span>
        </span>
      </button>
    </li>
  )
}
