import type { Fight, LogEvent, Metric } from './model.ts'
import type { Roster } from './analysis.ts'

export type Support = 'interrupt' | 'dispel'
export type Measure = Metric | 'received' | 'absorb'
export type Group = 'skill' | 'unit'
export type Range = [number, number]

export function contributor(r: Roster, id: string) {
  const a = r.actors.get(id)
  if (a?.kind === 'player') return id
  if (a?.owner && r.actors.get(a.owner)?.kind === 'player') return a.owner
  return ''
}

export function supportEvents(r: Roster, kind: Support): LogEvent[] {
  return r.tools.filter((e) => e.kind === kind && !!contributor(r, e.src))
}

export function incoming(m: Measure) {
  return m === 'taken' || m === 'received'
}

export function owner(r: Roster, e: LogEvent, m: Measure) {
  if (m === 'received')
    return e.kind === 'heal' && r.actors.get(e.dst)?.kind === 'player' ? e.dst : undefined
  if (m === 'absorb')
    return e.kind === 'absorb' && contributor(r, e.dst) ? contributor(r, e.src) : undefined
  return e[m]
}

export function measureEvents(f: Fight, r: Roster, m: Measure, id: string) {
  return f.events.filter((e) => owner(r, e, m) === id)
}

export type StatRow = ReturnType<typeof aggregate> & {
  key: string
  spell: string
  spellId?: number
  unit?: string
  entries: LogEvent[]
  casts?: number
}

export function aggregate(entries: LogEvent[]) {
  let total = 0,
    crit = 0,
    periodic = 0,
    excess = 0,
    shield = 0,
    count = 0
  let peak: LogEvent | undefined
  for (const e of entries) {
    const amount = e.amount || 0
    total += amount
    excess += e.excess || 0
    shield += e.shield || 0
    if (e.extra === '即死') continue
    count++
    if (e.crit) crit++
    if (e.periodic) periodic += amount
    if (!peak || amount > (peak.amount || 0)) peak = e
  }
  return { total, crit, periodic, excess, shield, count, peak }
}
const spellKey = (e: LogEvent) => (e.spellId ? 'id:' + e.spellId : 'name:' + e.spell)
export function groupEntries(
  entries: LogEvent[],
  group: Group,
  m: Measure,
  casts?: Map<string, number>,
) {
  const groups = new Map<string, LogEvent[]>()
  for (const e of entries) {
    const key = group === 'skill' ? spellKey(e) : incoming(m) ? e.src : e.dst
    const bucket = groups.get(key)
    if (bucket) bucket.push(e)
    else groups.set(key, [e])
  }
  const result: StatRow[] = []
  for (const [key, rows] of groups) {
    const first = rows[0],
      bySkill = group === 'skill'
    result.push({
      key,
      entries: rows,
      spell: bySkill ? first.spell : '',
      spellId: bySkill ? first.spellId : undefined,
      unit: bySkill ? undefined : key,
      casts: bySkill ? casts?.get(key) : undefined,
      ...aggregate(rows),
    })
  }
  return result.sort((a, b) => b.total - a.total || b.entries.length - a.entries.length)
}

export function playerStats(
  f: Fight,
  r: Roster,
  id: string,
  m: Measure,
  range: Range,
  group: Group,
) {
  const [start, end] = range,
    entries: LogEvent[] = [],
    casts = new Map<string, number>()
  let team = 0,
    pet = 0
  for (const e of f.events) {
    if (e.t < start || e.t > end) continue
    if (!incoming(m) && e.kind === 'cast' && contributor(r, e.src) === id) {
      const key = spellKey(e)
      casts.set(key, (casts.get(key) || 0) + 1)
    }
    const key = owner(r, e, m)
    if (!key) continue
    team += e.amount || 0
    if (key !== id) continue
    entries.push(e)
    if (!incoming(m) && e.src !== id) pet += e.amount || 0
  }
  const stats = aggregate(entries)
  return {
    ...stats,
    team,
    pet,
    entries,
    rows: groupEntries(entries, group, m, casts),
    seconds: end - start,
  }
}

export function series(events: LogEvent[], duration: number) {
  const step = Math.max(1, Math.ceil(duration / 120))
  const bars = Array.from({ length: Math.max(1, Math.ceil(duration / step)) }, (_, i) => ({
    start: i * step,
    end: Math.min(duration, (i + 1) * step),
    total: 0,
    count: 0,
  }))
  for (const e of events) {
    if (e.t < 0 || e.t > duration) continue
    const bin = bars[Math.min(bars.length - 1, Math.floor(e.t / step))]
    bin.total += e.amount || 0
    bin.count++
  }
  return { step, bars, peak: Math.max(1, ...bars.map((b) => b.total)) }
}

// A death need not be caused by a damage event. Never assign responsibility to a prior hit.
export function deathPacket(f: Fight, death: LogEvent, width = 8, at = f.events.indexOf(death)) {
  const dst = death.dst
  let from = Math.max(0, death.t - width),
    damage = 0,
    heal = 0,
    absorb = 0,
    overheal = 0
  const entries: LogEvent[] = []
  let last: LogEvent | undefined
  for (let i = at - 1; i >= 0; i--) {
    const e = f.events[i]
    if (e.t < from) break
    if (e.dst !== dst) continue
    if (e.kind === 'death') {
      from = e.t
      break
    }
    if (e.kind === 'damage') {
      damage += e.amount || 0
      if (!last) last = e
    } else if (e.kind === 'heal') {
      heal += e.amount || 0
      overheal += e.excess || 0
    } else if (e.kind === 'absorb') absorb += e.amount || 0
    else if (
      e.kind !== 'buff' &&
      e.kind !== 'debuff' &&
      e.kind !== 'dispel' &&
      e.kind !== 'resurrect'
    )
      continue
    entries.push(e)
  }
  return { death, from, damage, heal, absorb, overheal, entries: entries.reverse(), last }
}

// Relate the last visible cast or aura application to an actual interrupt/dispel.
// Filter by interrupted target and spell. Stop at intervening casts or removals.
export function precursor(f: Fight, e: LogEvent) {
  if (!e.extra || !e.dst || (e.kind !== 'interrupt' && e.kind !== 'dispel')) return
  const isCast = e.kind === 'interrupt'
  for (let i = f.events.indexOf(e) - 1; i >= 0; i--) {
    const line = f.events[i]
    if (isCast && e.t - line.t > 30) return
    if (line.kind === e.kind && line.dst === e.dst && line.extra === e.extra) return
    if (isCast) {
      if (line.src !== e.dst) continue
      if (line.kind === 'start') return match(line, e) ? line : undefined
      if (line.kind === 'cast' && match(line, e)) return
    } else {
      if (line.dst !== e.dst || !match(line, e)) continue
      if (line.kind === 'remove' && line.t < e.t - 0.1) return
      if (line.kind === 'buff' || line.kind === 'debuff') return line
    }
  }
}
function match(line: LogEvent, e: LogEvent) {
  const id = e.extraId
  return id && line.spellId ? line.spellId === id : line.spell === e.extra
}
