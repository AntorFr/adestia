import { Icon } from '../Icon.js'
import { KIND_WORD, PILL, type Pill as PillName } from './model.js'

/** The state pill of an imported component: a word AND an icon, never the tint alone. */
export function Pill({ pill, t }: { readonly pill: PillName; readonly t: (key: string) => string }) {
  const { word, icon, tone } = PILL[pill]
  return (
    <span className={`adestia-state adestia-state--${tone}`}>
      <Icon name={icon} />
      {t(word)}
    </span>
  )
}

/** The kind chip: Plugin, Skill, Agent, Instruction, Règle. Always beside a name. */
export function KindChip({ kind, t }: { readonly kind: string; readonly t: (key: string) => string }) {
  return <span className="adestia-state adestia-state--kind">{t(KIND_WORD[kind] ?? kind)}</span>
}
