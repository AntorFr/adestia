/** « Ce qu'il apporte »: the members grouped by kind with the count in the heading; a member without landing muted, with its reason. */

import { Icon } from '../Icon.js'
import { KIND_ICON, reasonText, type Member } from './model.js'

const ORDER = ['agent', 'skill', 'rule'] as const
const HEADING: Readonly<Record<string, string>> = { agent: 'Agents', skill: 'Skills', rule: 'Rules' }

export function MemberList({ members, t }: { readonly members: readonly Member[]; readonly t: (key: string) => string }) {
  const groups = ORDER.map((kind) => ({ kind, items: members.filter((member) => member.kind === kind) })).filter(
    (group) => group.items.length > 0,
  )
  return (
    <div className="adestia-members">
      {groups.map((group) => (
        <section key={group.kind} className="adestia-members__group">
          <h4 className="adestia-members__title">{`${t(HEADING[group.kind] ?? group.kind)} · ${group.items.length}`}</h4>
          <ul className="adestia-members__list">
            {group.items.map((member) => {
              const reason = member.landing !== undefined && 'reason' in member.landing ? member.landing.reason : undefined
              return (
                <li key={`${member.kind}/${member.name}`} className={reason ? 'adestia-member adestia-member--muted' : 'adestia-member'}>
                  <Icon name={reason ? 'circle-slash' : (KIND_ICON[member.kind] ?? 'file-text')} />
                  <span className="adestia-member__name">{member.name}</span>
                  {reason !== undefined && <span className="adestia-member__reason">{reasonText(reason, t)}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
