import { useDeferredValue, useMemo } from 'react'
import { Play } from 'lucide-react'
import { AbilityIcon, abilityHint } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { clock, fmt } from './analysis.ts'
import { bossBook, wasRead, type BookRow } from './bossBook.ts'
import type { Fight } from './model.ts'

const seconds = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))
const span = ([from, to]: [number, number], en: boolean) =>
  (seconds(from) === seconds(to) ? seconds(from) : seconds(from) + '–' + seconds(to)) +
  (en ? ' s' : ' 秒')
/** Two names, and how many more there are. */
const names = (by: string[], en: boolean) =>
  by.slice(0, 2).join(en ? ', ' : '、') +
  (by.length > 2 ? (en ? ' +' + (by.length - 2) : ' 等 ' + by.length + ' 个') : '')

/** Every ability of a boss that has no guide yet, from the player's own pulls. A row opens the
 * replay where the ability came for the first time. */
export function BossBook({ pulls, selected, en, watch }: {
  pulls: Fight[]
  selected: Fight
  en: boolean
  watch: (f: Fight, t: number) => void
}) {
  // A night of wipes takes a moment to read. The page is there before.
  const ready = useDeferredValue(true, wasRead(pulls))
  const book = useMemo(() => (ready ? bossBook(pulls) : []), [pulls, ready])
  const rows = book
    .map((row) => ({ row, at: row.seen.find((s) => s.fight === selected) ?? row.seen[0] }))
    .sort((a, b) => a.at.t - b.at.t)
  if (!rows.length) return null
  const heads = en
    ? ['Ability', 'First', 'Every', 'Uses', 'Players hit', 'Damage', 'Deaths']
    : ['技能', '首次', '间隔', '次数', '命中人数', '总伤害', '阵亡']
  return (
    <section className="an-book">
      <h3>
        {en ? 'Abilities' : '技能'} <small>{rows.length}</small>
        <span>
          {en
            ? pulls.length + (pulls.length === 1 ? ' pull' : ' pulls together')
            : pulls.length > 1
              ? pulls.length + ' 次尝试合计'
              : '1 次尝试'}
        </span>
      </h3>
      <table>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ row, at }) => (
            <Line key={row.spell} {...{ row, en }} boss={selected.name} at={at.t} open={() => watch(at.fight, at.t)} />
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Line({ row, boss, at, en, open }: {
  row: BookRow
  boss: string
  at: number
  en: boolean
  open: () => void
}) {
  const { spell, spellId, by, casts, gap, reach, people, damage, deaths, kicked, dispelled } = row
  const notes = [
    // The boss alone goes without saying.
    (by.length > 1 || (by.length && by[0] !== boss)) && names(by, en),
    kicked > 0 && (en ? 'interrupted ' + kicked + '×' : '打断 ' + kicked + ' 次'),
    dispelled > 0 && (en ? 'dispelled ' + dispelled + '×' : '驱散 ' + dispelled + ' 次'),
  ].filter(Boolean)
  const numbers = [casts, people, damage]
  return (
    <tr>
      <th scope="row">
        <button
          onClick={open}
          title={abilityHint({ id: spellId, name: spell })}
          aria-label={
            en
              ? 'Replay ' + abilityName(spell, spellId) + ' from ' + clock(at)
              : '从 ' + clock(at) + ' 回放' + abilityName(spell, spellId)
          }
        >
          <AbilityIcon id={spellId} name={spell} kind="cast" size={28} />
          <span>
            <b>{abilityName(spell, spellId)}</b>
            {notes.length > 0 && <small>{notes.join(' · ')}</small>}
          </span>
        </button>
      </th>
      <td>{clock(at)}</td>
      <td
        title={
          reach && reach[1] - reach[0] >= 1
            ? en
              ? 'Shortest ' + span([reach[0], reach[0]], en) + ', longest ' + span([reach[1], reach[1]], en)
              : '最短 ' + span([reach[0], reach[0]], en) + '，最长 ' + span([reach[1], reach[1]], en)
            : undefined
        }
      >
        {gap ? span(gap, en) : '—'}
      </td>
      {numbers.map((n, i) => (
        <td key={i} data-none={n ? undefined : ''}>
          {n === undefined ? '—' : fmt(n)}
        </td>
      ))}
      <td data-none={deaths ? undefined : ''} data-bad={deaths ? '' : undefined}>
        {deaths}
      </td>
      <td>
        <Play aria-hidden />
      </td>
    </tr>
  )
}
