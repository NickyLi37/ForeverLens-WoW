import { nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import { language } from './locale.ts'
import type { Actor } from './model.ts'
import type { ReactNode } from 'react'

/** `listed`: in a list of members, which says who recorded the log. */
export function Person({ r, actor, listed }: { r: Roster; actor: Actor; listed?: boolean }) {
  const src = classIcon(actor.spec)
  const label = r.name(actor.id)
  const name = <span data-raw="name">{label}</span>
  return (
    <span className="rs-person" style={{ color: nameColor(actor) }} data-raw="name" title={label}>
      {src && <img src={src} alt="" />}
      {listed ? <Named r={r} id={actor.id}>{name}</Named> : name}
    </span>
  )
}

const word = () => (language() ? 'Recorder' : '记录者')
/** Behind the name of whoever wrote the log, in every list of members. While names are hidden the
 *  roster does not say who that was, and a file without names does not know. */
export const Recorder = ({ r, id }: { r: Pick<Roster, 'recorder'>; id?: string }) =>
  id && id === r.recorder ? <em className="fl-recorder">{word()}</em> : null
/** The same behind a name in a menu of the system, which takes nothing but text. */
export const recorderNote = (r: Pick<Roster, 'recorder'>, id: string) =>
  id === r.recorder ? ' · ' + word() : ''
/** A name in a narrow list with that label. It goes below the name where both do not fit. */
export const Named = ({ r, id, children }: { r: Pick<Roster, 'recorder'>; id: string; children: ReactNode }) => (
  <span className="fl-named">
    {children}
    <Recorder r={r} id={id} />
  </span>
)
