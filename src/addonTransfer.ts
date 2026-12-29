import { fightName, type Roster } from './analysis.ts'
import { abilityName } from './abilityNames.ts'
import { t } from './locale.ts'
import { spiritReport } from './wildSpirits.ts'
import type { Fight } from './model.ts'
import type { DamageTarget, enemyBreakdown } from './summary.ts'

/** One Wild King attempt, never an archive or a list of GUIDs. The name
 * policy belongs to the export roster, exactly as for the enemy transfer. */
export function spiritTransfer(f: Fight, r: Roster) {
  const report = spiritReport(f)
  const time = f.started.slice(11, 19)
  if (!report?.blasts.length || report.blasts.length > 128 || report.observed > 1000 || !Number.isFinite(f.duration) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time) || f.duration > 86400 || f.duration <= 0) return
  const people = new Map<string, number>()
  const member = (id: string) => {
    if (!people.has(id)) people.set(id, people.size + 1)
    return people.get(id)!
  }
  const rows: number[][] = []
  const seconds = Math.ceil(f.duration)
  for (const b of report.blasts) {
    if (b.misses.length > 80 || b.t > seconds) return
    rows.push([b.number, Math.round(b.t * 1000), b.target ? member(b.target.who) : 0,
      b.target?.applied ? 1 : 0, b.hits.length, b.misses.length])
    for (const h of b.hits) rows.push([member(h.who), h.amount, h.lethal ? 1 : 0])
  }
  if (people.size > 80 || rows.some((row) => row.some((n) =>
    !Number.isSafeInteger(n) || n < 0 || n > 2147483647))) return
  const data = [
    ['FLW1', f.encounter, time, seconds, report.observed, report.blasts.length, people.size],
    ...[...people.keys()].map((id) => ['P', field(r.name(id))]),
    ...rows.map((row) => [row.length === 6 ? 'B' : 'H', ...row]),
  ].map((row) => row.join(',')).join(';') + ';END'
  if (new TextEncoder().encode(data).length <= 32000) return data
}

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
