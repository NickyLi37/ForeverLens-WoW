import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Play } from 'lucide-react'
import { AbilityIcon, abilityHint } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, type Roster } from './analysis.ts'
import { dispelKinds, dispelSummary, type DispelEnd, type DispelRow } from './dispels.ts'
import { language } from './locale.ts'
import type { Fight } from './model.ts'

const ends: Record<DispelEnd, [string, string]> = {
  dispelled: ['已驱散', 'Dispelled'],
  dead: ['阵亡', 'Died'],
  expired: ['到期', 'Ran out'],
  gone: ['提前消失', 'Ended early'],
  open: ['到战斗结束', 'Until the end'],
}
const order: DispelEnd[] = ['dead', 'expired', 'gone', 'open']
const long = (n: number | undefined, en: boolean) =>
  n === undefined ? '—' : n.toFixed(1) + (en ? ' s' : ' 秒')

/** One line for each debuff on top of the dispel page. A line opens to its entries. */
export function DispelSummary({
  f,
  r,
  seek,
  unit,
}: {
  f: Fight
  r: Roster
  seek: (t: number) => void
  unit: (id: string) => ReactNode
}) {
  const en = language()
  const rows = useMemo(() => dispelSummary(f, r), [f, r])
  const [open, show] = useState<number>()
  if (!rows.length) return null
  return (
    <section className="pr-frame an-dispels" aria-label={en ? 'Time to dispel' : '驱散用时'}>
      <div className="an-dispel an-heads">
        <span>{en ? 'Debuff' : '减益'}</span>
        <span>{en ? 'Dispelled' : '已驱散'}</span>
        <span>{en ? 'Median' : '中位用时'}</span>
        <span>{en ? 'Slowest' : '最慢'}</span>
        <span>{en ? 'Not dispelled' : '未驱散'}</span>
        <i />
      </div>
      {rows.map((row) => (
        <Line
          key={row.id}
          {...{ row, en, seek, unit }}
          twin={rows.some((x) => x !== row && x.spell === row.spell)}
          open={open === row.id}
          toggle={() => show(open === row.id ? undefined : row.id)}
        />
      ))}
    </section>
  )
}

function Line({
  row,
  en,
  twin,
  open,
  toggle,
  seek,
  unit,
}: {
  row: DispelRow
  en: boolean
  twin: boolean
  open: boolean
  toggle: () => void
  seek: (t: number) => void
  unit: (id: string) => ReactNode
}) {
  const { id, spell, kind, carried, done, median, slowest, missed, left } = row
  return (
    <>
      <button
        className="an-dispel fl-row"
        aria-expanded={open}
        aria-current={open}
        title={abilityHint({ id, name: spell })}
        onClick={toggle}
      >
        <span>
          <AbilityIcon id={id} name={spell} size={24} />
          <b>{abilityName(spell, id)}</b>
          {twin && <small>#{id}</small>}
          {kind && <small>{dispelKinds[kind][+en]}</small>}
          {carried && <em>{en ? 'Move first, then dispel' : '先跑位再驱散'}</em>}
        </span>
        <span>{done}</span>
        <span>{long(median, en)}</span>
        <span>{long(slowest, en)}</span>
        <span>{missed}</span>
        {open ? <ChevronDown /> : <ChevronRight />}
      </button>
      {open && (
        <div className="an-entries">
          {missed > 0 && (
            <p>
              {en ? 'Not dispelled: ' : '未驱散：'}
              {order
                .filter((end) => left[end])
                .map((end) => ends[end][+en] + ' ' + left[end])
                .join(' · ')}
            </p>
          )}
          <ol>
            {row.entries.map((e, i) => (
              <li key={i}>
                <button onClick={() => seek(e.t)}>
                  <time>{clock(e.t, true)}</time>
                  {unit(e.who)}
                  <span>{long(e.wait, en)}</span>
                  <span
                    data-end={e.end}
                    title={
                      e.end === 'gone'
                        ? en
                          ? 'No dispel in the log. Totems, immunities and Blessing of Freedom do that'
                          : '日志没有驱散记录，图腾、免疫和自由祝福都会这样'
                        : undefined
                    }
                  >
                    {ends[e.end][+en]}
                  </span>
                  <Play />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  )
}
