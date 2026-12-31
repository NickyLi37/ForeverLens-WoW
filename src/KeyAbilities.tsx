import { ChevronRight } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { abilityName } from './abilityNames.ts'
import { useModules } from './Modules.tsx'
import type { Query } from './finder.ts'
import type { AbilityUse } from './keyAbilities.ts'

type Column = { zh: string; en: string; read: (use: AbilityUse) => number | undefined; bad?: true }
const columns: Column[] = [
  { zh: '施放', en: 'Casts', read: (use) => use.casts },
  { zh: '命中人数', en: 'Players hit', read: (use) => use.people },
  { zh: '阵亡', en: 'Deaths', read: (use) => use.deaths, bad: true },
]
const interrupts: Column[] = [
  { zh: '打断', en: 'Interrupted', read: (use) => use.kicked },
  { zh: '漏断', en: 'Missed', read: (use) => use.missed, bad: true },
]

/** What the enemies did, for a fight that no mechanic card speaks about. */
export function KeyAbilities({ rows, en, find, all }: {
  rows: AbilityUse[]; en: boolean; find: (query: Query) => void
  /** Opens every ability of this boss, over all pulls. */
  all?: () => void
}) {
  const { guide, loot } = useModules()
  const shown = rows.some((use) => use.kicked !== undefined) ? [...columns, ...interrupts] : columns
  return (
    <section className="rv-skills" aria-labelledby="rv-skills">
      {all && (guide || loot) && (
        <button type="button" className="fl-link an-all" onClick={all}>
          {en ? 'All abilities' : '全部技能'}
          <ChevronRight />
        </button>
      )}
      <h3 id="rv-skills">{en ? 'Key abilities' : '关键技能'}</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">{en ? 'Ability' : '技能'}</th>
            {shown.map((c) => <th key={c.en} scope="col">{en ? c.en : c.zh}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((use) => (
            <tr key={use.spell}>
              <th scope="row">
                <button
                  type="button"
                  onClick={() => find({ spell: use.ids.map((id) => '#' + id).join(' ') || use.spell })}
                >
                  <AbilityIcon id={use.spellId} name={use.spell} kind="cast" size={24} />
                  <span>{abilityName(use.spell, use.spellId)}</span>
                  <ChevronRight />
                </button>
              </th>
              {shown.map((c) => {
                const n = c.read(use)
                return (
                  <td key={c.en} data-none={n ? undefined : ''} data-bad={c.bad && n ? '' : undefined}>
                    {n ?? '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
