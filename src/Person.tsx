import { nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import type { Actor } from './model.ts'

export function Person({ r, actor }: { r: Roster; actor: Actor }) {
  const src = classIcon(actor.spec)
  const label = r.name(actor.id)
  return (
    <span className="rs-person" style={{ color: nameColor(actor) }} data-raw="name" title={label}>
      {src && <img src={src} alt="" />}
      <span data-raw="name">{label}</span>
    </span>
  )
}
