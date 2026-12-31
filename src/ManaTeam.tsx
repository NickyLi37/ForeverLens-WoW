import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownNarrowWide,
  ArrowDownWideNarrow,
  ChevronDown,
  ChevronsUpDown,
  Skull,
  UsersRound,
} from 'lucide-react'
import { clock, fmt, type Roster } from './analysis.ts'
import { language } from './locale.ts'
import { manaName, type ManaMember, type ManaReport } from './mana.ts'
import { manaTerms } from './manaTerms.ts'
import { Person } from './Person.tsx'

/** The three largest sources of a fight have a colour each, all others share one. */
const tone = (report: ManaReport, id: number) =>
  ['power', 'accent', 'teal'][report.sources.findIndex((s) => s.id === id)] || 'other'

/** The chips are the key to the colours of the bars as well. */
export function SourceFilter({ report, spell, choose }: {
  report: ManaReport
  spell: number
  choose: (id: number) => void
}) {
  const en = language()
  const others = report.sources.slice(3)
  const other = others.find((s) => s.id === spell)
  const more = en ? 'Other sources' : '其他来源'
  return (
    <div className="mana-filter fl-filter" role="group" aria-label={manaTerms.source[+en]}>
      <button aria-pressed={!spell} onClick={() => choose(0)}>
        {en ? 'All sources' : '全部回蓝来源'}
      </button>
      {report.sources.slice(0, 3).map((s) => (
        <button key={s.id} aria-pressed={s.id === spell} onClick={() => choose(s.id === spell ? 0 : s.id)}>
          <i data-tone={tone(report, s.id)} />
          <span>{manaName(s)}</span>
          <b>{fmt(s.amount)}</b>
        </button>
      ))}
      {!!others.length && (
        <label data-on={!!other || undefined}>
          <i data-tone="other" />
          <span>{other ? manaName(other) : more}</span>
          <b>{fmt(other ? other.amount : others.reduce((n, s) => n + s.amount, 0))}</b>
          <ChevronDown />
          <select aria-label={more} value={other?.id ?? 0} onChange={(e) => choose(+e.target.value)}>
            <option value={0}>{more}</option>
            {others.map((s) => (
              <option key={s.id} value={s.id}>
                {manaName(s)} · {fmt(s.amount)}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

type Row = { member: ManaMember; amount: number; waste: number }
type Column = 'amount' | 'waste' | 'low'
// What a click asks for first: the largest amounts, but the lowest mana.
const rising: Record<Column, boolean> = { amount: false, waste: false, low: true }
/** Nothing for a member without a gain or a sample. He comes last, whichever way the list runs. */
function valueOf({ member, amount, waste }: Row, by: Column) {
  if (by === 'low') return member.low && member.low.power / member.low.cap
  return member.sources.length ? (by === 'amount' ? amount : waste) : undefined
}

export function ManaTeam({ r, report, rows, spell, selected, choose, healers, heal }: {
  r: Roster
  report: ManaReport
  rows: Row[]
  spell: number
  selected?: ManaMember
  choose: (id: string) => void
  /** Left out where the choice would change nothing. */
  healers?: boolean
  heal: (on: boolean) => void
}) {
  const en = language()
  const [sort, order] = useState<{ by: Column; up: boolean }>({ by: 'amount', up: false })
  const sorted = useMemo(() => {
    const { by, up } = sort
    return [...rows].sort((a, b) => {
      const x = valueOf(a, by), y = valueOf(b, by)
      if (x === undefined || y === undefined) return +(x === undefined) - +(y === undefined)
      return up ? x - y : y - x
    })
  }, [rows, sort])
  // Whoever is shown beside the list may stand far below in it.
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = list.current!
    const row = box.querySelector<HTMLElement>('[data-on]')
    if (row && row.offsetTop + row.offsetHeight > box.clientHeight)
      box.scrollTop = row.offsetTop - box.clientHeight / 2
  }, [])
  const most = Math.max(1, ...rows.map((row) => row.amount))
  const fell = new Map(r.deaths.map((e) => [e.dst, e.t]).reverse() as [string, number][])
  const head = (by: Column, label: string) => {
    const on = sort.by === by
    const Icon = !on ? ChevronsUpDown : sort.up ? ArrowDownNarrowWide : ArrowDownWideNarrow
    return (
      <th scope="col" aria-sort={!on ? undefined : sort.up ? 'ascending' : 'descending'}>
        <button onClick={() => order({ by, up: on ? !sort.up : rising[by] })}>
          <span>{label}</span>
          <Icon />
        </button>
      </th>
    )
  }
  return (
    <section className="mana-card mana-team" style={{ '--rows': rows.length } as React.CSSProperties}>
      <header>
        <UsersRound />
        <h3>{en ? 'Team mana' : '团队回蓝'}</h3>
        {healers !== undefined && (
          <label>
            <input type="checkbox" checked={healers} onChange={(e) => heal(e.target.checked)} />
            {en ? 'Healers only' : '只看治疗'}
          </label>
        )}
      </header>
      <div className="mana-scroll" ref={list}>
        <table>
          <colgroup>
            <col />
            <col className="mix" />
            <col className="amount" />
            <col className="waste" />
            <col className="low" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{en ? 'Player' : '成员'}</th>
              <th scope="col" className="mix">{en ? 'Sources' : '来源构成'}</th>
              {head('amount', manaTerms.gained[+en])}
              {head('waste', manaTerms.waste[+en])}
              {head('low', manaTerms.lowest[+en])}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const { member } = row
              const { actor, sources, low } = member
              const amount = valueOf(row, 'amount'), waste = valueOf(row, 'waste')
              const died = fell.get(actor.id)
              const parts = spell ? sources.filter((s) => s.id === spell) : sources
              const other = parts.filter((s) => tone(report, s.id) === 'other')
              return (
                <tr key={actor.id} className="fl-row" data-on={member === selected || undefined} onClick={() => choose(actor.id)}>
                  <th scope="row">
                    <span>
                      <button aria-pressed={member === selected}>
                        <Person r={r} actor={actor} listed />
                      </button>
                      {died !== undefined && (
                        <span className="fell" role="img" title={clock(died) + (en ? ' died' : ' 阵亡')}>
                          <Skull />
                          <span>{clock(died)}</span>
                        </span>
                      )}
                    </span>
                  </th>
                  <td className="mix">
                    {!!amount && (
                      <span
                        className="mana-mix"
                        style={{ width: (amount / most) * 100 + '%' }}
                        title={parts.map((s) => manaName(s, actor) + ' ' + fmt(s.amount)).join('\n')}
                      >
                        {report.sources.slice(0, 3).map((lead) => {
                          const part = parts.find((s) => s.id === lead.id)
                          return part?.amount ? (
                            <i key={lead.id} data-tone={tone(report, lead.id)} style={{ flexGrow: part.amount }} />
                          ) : null
                        })}
                        {other.some((s) => s.amount) && (
                          <i data-tone="other" style={{ flexGrow: other.reduce((n, s) => n + s.amount, 0) }} />
                        )}
                      </span>
                    )}
                  </td>
                  <td>{amount === undefined ? '—' : <b>{fmt(amount)}</b>}</td>
                  <td>{waste === undefined ? '—' : fmt(waste)}</td>
                  <td>
                    {low ? (
                      <>
                        <b>{((100 * low.power) / low.cap).toFixed(1)}%</b> <span>{clock(low.t)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
