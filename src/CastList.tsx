import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Droplet, List, Play } from 'lucide-react'
import { clock, fmt, type Roster } from './analysis.ts'
import { spellName } from './castMarks.ts'
import {
  Choice,
  count,
  lasting,
  lostReason,
  others,
  selfDamage,
  Spell,
  Stamp,
  statusWord,
  Who,
} from './CastParts.tsx'
import { isCast, landed, landing, type CastSpan } from './castTimeline.ts'
import { language, t } from './locale.ts'
import { recorderNote } from './Person.tsx'

const kinds = ['cast', 'failed', 'interrupted', 'cut', 'mana', 'summon', 'auto'] as const
type Kind = (typeof kinds)[number]
const kindNames: Record<Kind, [string, string]> = {
  cast: ['施法', 'Casts'],
  failed: ['取消', 'Cancelled'],
  interrupted: ['被打断', 'Interrupted'],
  cut: ['中断', 'Cut short'],
  mana: ['回蓝', 'Mana'],
  summon: ['召唤', 'Summons'],
  auto: ['自动射击', 'Auto shots'],
}
const kindOf = (s: CastSpan) => (landed(s) ? 'cast' : s.status) as Kind

export type Filter = { kind?: Kind; spell?: string; target?: string }
const reaches = (s: CastSpan, id: string) => s.dst === id || !!s.targets?.includes(id)
export const passes = (s: CastSpan, { kind, spell, target }: Filter) =>
  (!kind || kindOf(s) === kind) &&
  (!spell || spellName(s) === spell) &&
  (!target || reaches(s, target))

/** The rows of the list as a file. Healing, damage and mana have a column each, so they add up.
 * What a cast did to its own caster is no damage done and stands in the notes. */
export function castTable(rows: CastSpan[], r: Roster, timed: boolean, en: boolean) {
  const heads = en
    ? [
        'Start (s)', 'End (s)', 'Cast (s)', 'Caster', 'Spell', 'Spell ID', 'Target', 'Targets',
        'Status', 'Effective healing', 'Overheal', 'Damage', 'Effective mana', 'Overflow', 'Crit', 'Note',
      ]
    : [
        '开始秒', '结束秒', '读条秒', '施法者', '技能', '技能 ID', '目标', '目标数',
        '状态', '有效治疗', '过量治疗', '伤害', '有效回蓝', '溢出', '暴击', '备注',
      ]
  return [
    heads.map((h) => t(h)),
    ...rows.map((s) => {
      const mana = s.status === 'mana'
      const own = s.self ? s.amount : s.hurt
      const ran = +(s.end - s.start).toFixed(3)
      return [
        s.start,
        s.end,
        // Zero is an instant. Without cast starts in the log nobody knows.
        isCast(s) && (ran || timed) ? ran : '',
        r.name(s.src),
        spellName(s),
        s.spellId,
        s.dst && r.name(s.dst),
        s.dst && others(s) + 1,
        t(statusWord(s, timed, en)),
        s.mends ? s.amount : '',
        s.mends ? (s.excess ?? 0) : '',
        mana || s.mends || s.self ? '' : s.amount,
        mana ? s.amount : '',
        mana ? (s.excess ?? 0) : '',
        s.crit ? t(en ? 'Crit' : '暴击') : '',
        t(own ? selfDamage(en) + ' ' + own : lostReason(s, r, en)),
      ]
    }),
  ]
}

const ROW = 34
const HEAD = 28
const SEEN = 10
export function CastList({
  spans,
  open,
  rows,
  r,
  timed,
  healer,
  time,
  picked,
  pick,
  play,
  filter,
  refine,
}: {
  /** Of the whole fight, of its open part, and what the filters leave of that. */
  spans: CastSpan[]
  open: CastSpan[]
  rows: CastSpan[]
  r: Roster
  timed: boolean
  /** Whether the columns speak of healing or of damage. */
  healer: boolean
  time: string
  picked?: number
  pick: (id: number) => void
  play: (s: CastSpan) => void
  filter: Filter
  refine: (f: Filter) => void
}) {
  const en = language()
  const area = useRef<HTMLDivElement>(null)
  const [top, scrolled] = useState(0)
  const at = rows.findIndex((s) => s.id === picked)
  const fresh = useRef(true)
  useLayoutEffect(() => {
    const box = area.current!
    if (at < 0) return
    const y = at * ROW
    const visible = y >= box.scrollTop && y + ROW <= box.scrollTop + SEEN * ROW
    // Three casts before the picked one say what led to it.
    if (fresh.current || !visible) box.scrollTop = y - 3 * ROW
    fresh.current = false
  }, [picked])
  const press = (e: KeyboardEvent) => {
    const next =
      e.key === 'ArrowUp' ? rows[at - 1] : e.key === 'ArrowDown' ? rows[at + 1] : undefined
    if (e.key === 'Enter' && e.target === area.current && rows[at]) play(rows[at])
    else if (next) pick(next.id)
    else return
    e.preventDefault()
  }
  // A long fight has hundreds of rows. Only those in sight are built.
  const first = Math.max(0, Math.min(rows.length - SEEN, Math.floor(top / ROW)) - 6)
  const last = Math.min(rows.length, first + SEEN + 12)
  const some = open.filter((s) => passes(s, { ...filter, kind: undefined }))
  const parts = kinds
    .map((kind) => ({ kind, size: some.filter((s) => kindOf(s) === kind).length }))
    .filter(({ kind, size }) => size || filter.kind === kind)
  const spells = [...new Map(spans.map((s) => [spellName(s), s])).keys()]
  const targets = [...new Set(spans.flatMap((s) => s.targets ?? (s.dst ? [s.dst] : [])))]
  const chip = (label: string, size: number, kind?: Kind) => (
    <button
      key={label}
      type="button"
      aria-pressed={filter.kind === kind}
      onClick={() => refine({ ...filter, kind })}
    >
      {label} <small>{size}</small>
    </button>
  )
  const columns = healer
    ? [en ? 'Effective' : '有效', en ? 'Overheal' : '过量']
    : [en ? 'Damage' : '伤害']
  return (
    <div className="ct-card ct-list">
      <div className="ct-head">
        <List />
        <h3>{en ? 'Casts' : '施法记录'}</h3>
        <small>{time + ' · ' + count(rows.length, en, '条', 'row')}</small>
        {parts.length > 1 && (
          <span className="ct-chips fl-filter" role="group" aria-label={en ? 'Kind' : '类别'}>
            {chip(en ? 'All' : '全部', some.length)}
            {parts.map(({ kind, size }) => chip(kindNames[kind][+en], size, kind))}
          </span>
        )}
        <span className="ct-push" />
        <Choice
          small
          label={en ? 'Spell' : '技能'}
          value={filter.spell ?? ''}
          set={(spell) => refine({ ...filter, spell: spell || undefined })}
          options={
            <>
              <option value="">{en ? 'All spells' : '全部技能'}</option>
              {spells.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </>
          }
        >
          <span>{filter.spell ?? (en ? 'All spells' : '全部技能')}</span>
        </Choice>
        <Choice
          small
          label={en ? 'Target' : '目标'}
          value={filter.target ?? ''}
          set={(target) => refine({ ...filter, target: target || undefined })}
          options={
            <>
              <option value="">{en ? 'All targets' : '全部目标'}</option>
              {targets.map((id) => (
                <option key={id} value={id}>
                  {r.name(id)}
                  {recorderNote(r, id)}
                </option>
              ))}
            </>
          }
        >
          <span data-raw={filter.target && 'name'}>
            {filter.target ? r.name(filter.target) : en ? 'All targets' : '全部目标'}
          </span>
        </Choice>
      </div>
      <div
        ref={area}
        className="ct-rows"
        style={{ height: HEAD + Math.min(SEEN, Math.max(rows.length, 3)) * ROW + 1 }}
        tabIndex={0}
        role="group"
        aria-label={en ? 'Casts, one per row' : '施法记录'}
        onKeyDown={press}
        onScroll={(e) => scrolled(e.currentTarget.scrollTop)}
      >
        <table className={'ct-table' + (healer ? '' : ' is-harm')} aria-rowcount={rows.length + 1}>
          <thead>
            <tr>
              <th scope="col">{en ? 'Time' : '时间'}</th>
              <th scope="col">{en ? 'Spell' : '技能'}</th>
              <th scope="col">{en ? 'Target' : '目标'}</th>
              <th scope="col">{en ? 'Cast' : '读条'}</th>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
              <th aria-label={en ? 'Replay' : '回放'} />
            </tr>
          </thead>
          <tbody>
            {first > 0 && <tr className="is-gap" style={{ height: first * ROW }} />}
            {rows.slice(first, last).map((s, i) => (
              <Row
                key={s.id}
                {...{ s, r, timed, healer, en, play }}
                index={first + i + 2}
                on={s.id === picked}
                pick={() => pick(s.id)}
              />
            ))}
            {last < rows.length && (
              <tr className="is-gap" style={{ height: (rows.length - last) * ROW }} />
            )}
          </tbody>
        </table>
        {!rows.length && (
          <p className="ct-none">
            {open.length
              ? en ? 'No casts match the filters' : '没有符合筛选的记录'
              : en ? 'No casts in this part of the fight' : '这段时间没有施法'}
          </p>
        )}
      </div>
    </div>
  )
}

function Row({
  s,
  r,
  timed,
  healer,
  en,
  index,
  on,
  pick,
  play,
}: {
  s: CastSpan
  r: Roster
  timed: boolean
  healer: boolean
  en: boolean
  index: number
  on: boolean
  pick: () => void
  play: (s: CastSpan) => void
}) {
  const none = <span className="is-faint">—</span>
  const lost = isCast(s) && !landed(s)
  const reason = lost && lostReason(s, r, en)
  let bar: ReactNode = none
  if (lasting(s, en))
    bar = (
      <>
        {s.status === 'channel' && <small>{en ? 'Channel ' : '引导 '}</small>}
        {lasting(s, en)}
      </>
    )
  else if (s.status === 'instant' && timed)
    bar = <span className="is-faint">{statusWord(s, timed, en)}</span>
  const over = (
    <span className={'ct-over-bar' + (s.amount ? '' : ' is-all')}>
      {s.amount ? '' : en ? 'All ' : '全部 '}
      {fmt(s.excess ?? 0)}
      <i>
        <i style={{ width: (100 * (s.excess ?? 0)) / ((s.excess ?? 0) + (s.amount ?? 0)) + '%' }} />
      </i>
    </span>
  )
  const crit = s.crit && <small className="is-gold">{en ? 'Crit' : '暴击'}</small>
  const mana = s.status === 'mana'
  const spilt = mana && !!s.excess && (
    <small>
      {en ? 'Overflow ' : '溢出 '}
      {fmt(s.excess)}
    </small>
  )
  // In a healer's list damage is the odd one out, and healing in everybody else's.
  const odd = !mana && s.amount != null && (!!s.mends !== healer || !!s.self)
  const word = s.mends
    ? en ? 'Healing' : '治疗'
    : s.self
      ? selfDamage(en)
      : en ? 'Damage' : '伤害'
  const amount = mana ? (
    <span className="ct-mana">
      {!healer && spilt}
      <Droplet />+{fmt(s.amount ?? 0)}
    </span>
  ) : s.amount == null ? (
    none
  ) : (
    <span className="ct-amount">
      {!!s.hurt && <small>{selfDamage(en)} {fmt(s.hurt)}</small>}
      {crit}
      {odd && <small>{word}</small>}
      <span className={s.amount ? '' : 'is-faint'}>{fmt(s.amount)}</span>
    </span>
  )
  return (
    <tr className="fl-row" aria-rowindex={index} aria-current={on || undefined} onClick={pick}>
      <th scope="row">
        <Stamp at={landing(s)} />
      </th>
      <td>
        <Spell spell={s.spell} spellId={s.spellId} label={spellName(s)} />
      </td>
      <td>{s.dst ? <Who r={r} id={s.dst} more={others(s)} /> : none}</td>
      <td>{bar}</td>
      {lost ? (
        <td colSpan={healer ? 2 : 1} className={s.status === 'interrupted' ? 'is-red' : 'is-gold'}>
          {statusWord(s, timed, en)}
          {reason && <small className="ct-why" data-raw={s.by && 'name'}>{reason}</small>}
        </td>
      ) : (
        <>
          <td>{amount}</td>
          {healer && <td>{mana ? spilt || none : s.mends && s.excess ? over : none}</td>}
        </>
      )}
      <td>
        <button
          type="button"
          className="ct-icon"
          tabIndex={on ? 0 : -1}
          title={en ? 'Replay from −2 s' : '提前 2 秒回放'}
          aria-label={(en ? 'Replay from −2 s, ' : '提前 2 秒回放 ') + clock(landing(s))}
          onClick={(e) => {
            e.stopPropagation()
            play(s)
          }}
        >
          <Play />
        </button>
      </td>
    </tr>
  )
}
