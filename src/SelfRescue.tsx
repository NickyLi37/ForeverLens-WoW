import { useMemo } from 'react'
import { Play } from 'lucide-react'
import { AbilityIcon, abilityHint } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, fmt, type Roster } from './analysis.ts'
import { hardest, hardSeconds, rescue, tanked } from './defensives.ts'
import { language } from './locale.ts'
import type { Fight, LogEvent } from './model.ts'
import type { Range } from './playerStats.ts'
import { supplyInfo, supplyName } from './supplyCatalog.ts'

/** The bag calls an item by another name than the spell it casts. */
const nameOf = (name: string, id: number) =>
  language() && supplyInfo(id) ? supplyName(id, true) : abilityName(name, id)
function Entry({ id, name, note }: { id: number; name: string; note?: string }) {
  return (
    <>
      <AbilityIcon id={id} name={name} size={18} />
      {nameOf(name, id)}
      {note && <small>{note}</small>}
    </>
  )
}

/** What a member did against his death: used in the last ten seconds, still on the body, and used
 *  in the whole fight. */
export function RescueNote({ f, death, seek }: { f: Fight; death: LogEvent; seek: (t: number) => void }) {
  const en = language()
  const { used, active, uses } = useMemo(() => rescue(f, death), [f, death])
  const none = <span>{en ? 'None' : '无'}</span>
  return (
    <dl className="an-rescue">
      <div>
        <dt>{en ? 'Used in the last 10 s' : '前 10 秒用过'}</dt>
        <dd>
          {used.length
            ? used.map((u) => (
                <button
                  key={u.id + '-' + u.t}
                  title={abilityHint({ id: u.id, name: nameOf(u.name, u.id) })}
                  onClick={() => seek(u.t)}
                >
                  <Entry
                    {...u}
                    note={en ? `${u.before.toFixed(1)} s before` : `${u.before.toFixed(1)} 秒前`}
                  />
                </button>
              ))
            : none}
        </dd>
      </div>
      <div>
        <dt>{en ? 'Still active' : '身上还有'}</dt>
        <dd>
          {active.length
            ? active.map((s, i) => (
                <span key={i} title={abilityHint({ id: s.id, name: nameOf(s.name, s.id) })}>
                  <Entry
                    {...s}
                    note={
                      s.left === undefined
                        ? undefined
                        : en
                          ? `${s.left.toFixed(1)} s left`
                          : `剩 ${s.left.toFixed(1)} 秒`
                    }
                  />
                </span>
              ))
            : none}
        </dd>
      </div>
      <div>
        <dt>{en ? 'Used this fight' : '本场用过'}</dt>
        <dd>
          {uses.length
            ? uses.map((u) => (
                <span key={u.id} title={abilityHint({ id: u.id, name: nameOf(u.name, u.id) })}>
                  <Entry {...u} note={en ? '×' + u.count : `${u.count} 次`} />
                </span>
              ))
            : none}
        </dd>
      </div>
    </dl>
  )
}

/** The hardest stretches of a tank with what was on him at the time. A click plays them. */
export function Hardest({
  f,
  r,
  id,
  range,
  seek,
}: {
  f: Fight
  r: Roster
  id: string
  range: Range
  seek: (t: number) => void
}) {
  const en = language()
  const tank = useMemo(() => tanked(f, r, id), [f, r, id])
  const rows = useMemo(() => (tank ? hardest(f, r, id, range) : []), [f, r, id, range, tank])
  if (!rows.length) return null
  return (
    <section className="an-hard" aria-labelledby="an-hard">
      <h3 id="an-hard">{en ? `Hardest ${hardSeconds} seconds` : `承伤最高的 ${hardSeconds} 秒`}</h3>
      <div>
        {rows.map(({ from, to, total, cover }) => (
          <button
            key={from}
            title={(en ? 'Play from ' : '从这里回放：') + clock(from, true)}
            onClick={() => seek(from)}
          >
            <time>
              {clock(from)}–{clock(to)}
            </time>
            <b>{fmt(total)}</b>
            <Play />
            <span>
              {cover.length
                ? cover.map((c) => (
                    <span key={c.name}>
                      <Entry
                        {...c}
                        note={
                          c.seconds > to - from - 0.1
                            ? undefined
                            : c.seconds.toFixed(1) + (en ? ' s' : ' 秒')
                        }
                      />
                    </span>
                  ))
                : en
                  ? 'No defensives'
                  : '无减伤'}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
