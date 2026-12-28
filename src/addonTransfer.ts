import { fightName, type Roster } from './analysis.ts'
import { abilityName } from './abilityNames.ts'
import { t } from './locale.ts'
import type { Fight } from './model.ts'
import type { DamageTarget, enemyBreakdown } from './summary.ts'

// The addon accepts delimited, plain UTF-8. No identifiers of characters,
// realms, instances or spawns are needed to reconnect the two directions.
export const field = (s: string) => [...s.replace(/[;,|\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()]
  .slice(0, 60).join('') || '—'

type Breakdown = ReturnType<typeof enemyBreakdown>
type Amounts = { id: number; name: string; out: number; taken: number }

/** FLE1 carries one selected target (or explicitly selected group), with
 * independent totals by member and by ability. No log or session matching. */
export function enemyTransfer(f: Fight, r: Roster, target: DamageTarget,
  dealt: Breakdown, received: Breakdown, demo = false) {
  const members = new Map<string, Amounts>()
  const skills = new Map<string | number, Amounts>()
  for (const [report, column] of [[dealt, 'out'], [received, 'taken']] as const) {
    for (const e of report.members) {
      const row = members.get(e.actor) ?? {
        id: r.actors.get(e.actor)?.spec || 0, name: r.name(e.actor), out: 0, taken: 0,
      }
      row[column] += e.amount
      members.set(e.actor, row)
    }
    for (const e of report.spells) {
      const key = e.id || e.spell
      const row = skills.get(key) ?? {
        id: e.id || 0, name: abilityName(e.spell, e.id), out: 0, taken: 0,
      }
      row[column] += e.amount
      skills.set(key, row)
    }
  }
  if (!members.size || !skills.size || members.size > 80 || skills.size > 500 ||
      !target.ids.size || target.ids.size > 5000 || !/^\d\d:\d\d:\d\d$/.test(f.started.slice(11, 19))) return
  const rows = [
    ['FLE1', field(t(fightName(f))), f.started.slice(11, 19), Math.ceil(f.duration), demo ? 1 : 0],
    ['E', field(target.name), target.npc || 0, target.ids.size, Math.round(target.first * 1000), target.total, target.incoming],
    ['N', members.size, skills.size],
  ]
  for (const [type, entries] of [['P', members], ['S', skills]] as const) {
    let out = 0, taken = 0
    for (const e of entries.values()) {
      rows.push([type, e.id, field(e.name), e.out, e.taken])
      out += e.out
      taken += e.taken
    }
    if (out !== target.total || taken !== target.incoming) return
  }
  if (rows.some((row) => row.some((n) => typeof n === 'number' &&
    (!Number.isSafeInteger(n) || n < 0 || n > 2147483647)))) return
  const text = rows.map((row) => row.join(',')).join(';') + ';END'
  if (new TextEncoder().encode(text).length <= 32000) return text
}
