import type { ReactNode } from 'react'
import { ChevronDown, Play } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, fmt, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import { Named } from './Person.tsx'
import { spellName, type SpellLane } from './castMarks.ts'
import { isCast, landed, landing, type CastSpan, type FightCasts } from './castTimeline.ts'
import { language, t } from './locale.ts'
import type { Fight } from './model.ts'
import type { Seek } from './watch.ts'

/** What both views get from the page. */
export type CastsPage = {
  f: Fight
  r: Roster
  casts: FightCasts
  seek: Seek
  /** The switch between the views, first in the bar of either. */
  modes: ReactNode
}

// ---- words ----

export const seconds = (n: number, en: boolean) => n.toFixed(1) + (en ? ' s' : ' 秒')
export const period = (from: number, to: number) => clock(from) + '–' + clock(to)
/** 3 次, 3 hits, 1 hit. */
export const count = (n: number, en: boolean, zh: string, one: string) =>
  n + ' ' + (en ? one + (n === 1 ? '' : 's') : zh)

/** One word for what became of a cast, in the list, the file and the tips. */
export function statusWord(s: CastSpan, timed: boolean, en: boolean) {
  switch (s.status) {
    case 'instant':
      if (timed) return en ? 'Instant' : '瞬发'
    // Without cast starts in the log nobody knows whether there was a bar.
    case 'cast':
      return en ? 'Cast' : '已施放'
    case 'channel':
      return en ? 'Channelled' : '引导'
    case 'failed':
      return en ? 'Cancelled' : '取消'
    case 'interrupted':
      return en ? 'Interrupted' : '被打断'
    case 'cut':
      return en ? 'Cut short' : '中断'
    case 'summon':
      return en ? 'Summon' : '召唤'
    case 'mana':
      if (s.periodic) return en ? 'Mana tick' : '周期回蓝'
      return en ? 'Mana' : '回蓝'
    case 'auto':
      return en ? 'Auto Shot' : '自动射击'
  }
}
export const selfDamage = (en: boolean) => (en ? 'Self-damage' : '自伤')
// The client says no more than that the cast stopped.
const plain = new Set(['已打断', '已打斷', '被打断', '被打斷', 'Interrupted'])
/** Why a cast did not land, as far as the log tells. */
export function lostReason(s: CastSpan, r: Roster, en: boolean) {
  if (s.cause) return s.cause === 'died' ? (en ? 'died' : '阵亡') : en ? 'fight ended' : '战斗结束'
  if (s.status === 'interrupted')
    return [s.reason && abilityName(s.reason), s.by && r.name(s.by)].filter(Boolean).join(' · ')
  const said = s.reason && !plain.has(s.reason) ? t(s.reason) : ''
  // The sentence is in the language of the client that wrote the log.
  return en && /[\u3400-\u9fff]/.test(said) ? '' : said
}
/** How long the bar or the channel ran. Empty for a cast without either. */
export const lasting = ({ start, end }: CastSpan, en: boolean) =>
  end - start < 0.05 ? '' : seconds(end - start, en)
export const others = (s: CastSpan) => (s.targets?.length ?? 1) - 1

/** A cast in one line, for a tip and for a screen reader. */
export function sayCast(s: CastSpan, r: Roster, timed: boolean, en: boolean) {
  const more = others(s) ? ' +' + others(s) : ''
  const to = s.dst ? ' → ' + r.name(s.dst) + more : ''
  const parts = [clock(landing(s), true) + ' ' + spellName(s) + to]
  if (s.status === 'mana') parts.push(statusWord(s, timed, en))
  const ran = lasting(s, en)
  if (ran) parts.push((s.status === 'channel' ? (en ? 'channel ' : '引导 ') : en ? 'cast ' : '读条 ') + ran)
  if (isCast(s) && !landed(s))
    parts.push([statusWord(s, timed, en), lostReason(s, r, en)].filter(Boolean).join(' '))
  if (s.amount != null) {
    const healing = s.mends || s.status === 'mana'
    const word = healing ? (en ? 'effective' : '有效') : s.self ? selfDamage(en) : en ? 'damage' : '伤害'
    parts.push(word.toLowerCase() + ' ' + fmt(s.amount))
    if (healing && s.excess)
      parts.push(
        (s.mends ? (en ? 'overheal ' : '过量 ') : en ? 'overflow ' : '溢出 ') + fmt(s.excess),
      )
  }
  if (s.hurt) parts.push(selfDamage(en).toLowerCase() + ' ' + fmt(s.hurt))
  if (s.kills) parts.push((en ? 'killed ' : '致死 ') + s.kills.map(r.name).join(en ? ', ' : '、'))
  return parts.join(' · ')
}

// ---- small parts ----

/** The second is what is read. The fraction only orders two events inside it. */
export function Stamp({ at, places = 3 }: { at: number; places?: number }) {
  const [whole, rest] = clock(+at.toFixed(places), true).split('.')
  return (
    <span className="ct-stamp">
      {whole}
      <small>{'.' + rest.slice(0, places)}</small>
    </span>
  )
}
/** `listed`: a row of its own in a list of members, which says who recorded the log. */
export function Who({ r, id, more = 0, listed }: { r: Roster; id: string; more?: number; listed?: boolean }) {
  const a = r.actors.get(id)
  const member = a?.kind === 'player'
  const icon = member && classIcon(a.spec)
  const name = (
    <b data-raw="name" title={r.name(id)} style={member ? { color: nameColor(a) } : undefined}>
      {r.name(id)}
    </b>
  )
  return (
    <span className="ct-who">
      {icon && <img src={icon} alt="" />}
      {listed ? <Named r={r} id={id}>{name}</Named> : name}
      {more > 0 && <small>{'+' + more}</small>}
    </span>
  )
}
export function Spell({
  spell,
  spellId,
  label,
  size = 20,
}: {
  spell: string
  spellId?: number
  label?: string
  size?: number
}) {
  return (
    <span className="ct-spell">
      <AbilityIcon id={spellId} name={spell} size={size} />
      <span>{label ?? abilityName(spell, spellId)}</span>
    </span>
  )
}
/** Names a lane. The number is what the open part holds of it. */
export function SpellLabel({ lane, count }: { lane: SpellLane; count: number }) {
  const { spell, spellId } = lane.first
  return (
    <>
      <span className={'ct-lane-name is-' + (lane.tone ?? 'plain')}>
        <Spell spell={spell} spellId={spellId} label={lane.key} size={18} />
      </span>
      <small>{count || ''}</small>
    </>
  )
}
/** A choice that shows its value in the words of the page and opens as the list of the system. */
export function Choice({
  label,
  value,
  set,
  small,
  children,
  options,
}: {
  label: string
  value: string | number
  set: (value: string) => void
  small?: boolean
  children: ReactNode
  options: ReactNode
}) {
  return (
    <label className={'ct-choice' + (small ? ' is-small' : '')}>
      {children}
      <ChevronDown aria-hidden />
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {options}
      </select>
    </label>
  )
}
export function ReplayButton({ at, who, seek }: { at: number; who?: string; seek: Seek }) {
  return (
    <button type="button" className="ct-replay" onClick={() => seek(Math.max(0, at - 2), who, true)}>
      <Play />
      {language() ? 'Replay from −2 s' : '提前 2 秒回放'}
    </button>
  )
}
/** A figure of the summary with its name before it. */
export function Fact({
  name,
  children,
  sub,
  tone,
}: {
  name: string
  children: ReactNode
  sub?: ReactNode
  tone?: string
}) {
  return (
    <span className="ct-fact">
      <small>{name}</small>
      <b className={tone && 'is-' + tone}>{children}</b>
      {sub && <small>{sub}</small>}
    </span>
  )
}
