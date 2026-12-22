import { atOrBefore, mechanicEvent, roster, summarize } from './analysis.ts'
import { deathPacket } from './playerStats.ts'
import { bossHealth, damageTargets } from './summary.ts'
import type { Fight, Sample } from './model.ts'

export function isAttempt(f: Fight) {
  return f.result !== 'pack' && Number.isFinite(f.duration) && f.duration > 0 && f.events.length > 0
}

function sameBoss(a: Fight, b: Fight) {
  if (a.result === 'pack' || b.result === 'pack') return false
  if (a.encounter && b.encounter) return a.encounter === b.encounter
  return a.zone === b.zone && a.name.trim() === b.name.trim()
}

// Different clients may log the same pull a few milliseconds apart. Require a
// shared unit before folding close timestamps, so unrelated raids are retained.
function duplicate(a: Fight, b: Fight) {
  if (a.id === b.id) return true
  if (a.difficulty !== b.difficulty) return false
  const delta = Math.abs(Date.parse(a.started + 'Z') - Date.parse(b.started + 'Z'))
  if (delta > 1000 || !Number.isFinite(delta)) return false
  const units = new Set(
    a.actors
      .filter((unit) => unit.kind === 'player' || unit.kind === 'boss')
      .map((unit) => unit.id),
  )
  if (!units.size || !b.actors.length) return delta === 0
  return b.actors.some((unit) => units.has(unit.id))
}
function preferable(a: Fight, b: Fight) {
  if (isAttempt(a) !== isAttempt(b)) return isAttempt(a)
  if ((a.result === 'partial') !== (b.result === 'partial')) return b.result === 'partial'
  return a.events.length > b.events.length
}
export function candidates(f: Fight, all: Fight[]) {
  let duplicates = 0
  const group: Fight[] = []
  for (const target of all) {
    if (target.id === f.id || !sameBoss(f, target)) continue
    if (duplicate(f, target)) {
      duplicates++
      continue
    }
    const existing = group.findIndex((g) => duplicate(g, target))
    if (existing < 0) group.push(target)
    else {
      duplicates++
      if (preferable(target, group[existing])) group[existing] = target
    }
  }
  const list = group.filter(isAttempt).sort((a, b) => b.started.localeCompare(a.started))
  const priority = (t: Fight) =>
    Number(t.result === 'partial') * 4 +
    Number(t.difficulty !== f.difficulty) * 2 +
    Number(t.size !== f.size)
  const distance = (t: Fight) => Math.abs(Date.parse(t.started + 'Z') - Date.parse(f.started + 'Z'))
  const reference = list
    .slice()
    .sort((a, b) => priority(a) - priority(b) || distance(a) - distance(b))[0]
  return { list, duplicates, skipped: group.length - list.length, reference }
}

export type AttemptTab = 'taken' | 'mechanics' | 'casts' | 'targets'
export type SpellEvidence = {
  name: string
  id?: number
  value: number
  count: number
  targets: Set<string>
  first: number
}
export function snapshot(f: Fight, to: number, hidden: boolean) {
  const r = roster(f, hidden)
  const total = summarize(f, 0, to).total
  const skills: Record<AttemptTab, Map<string, SpellEvidence>> = {
    taken: new Map(),
    mechanics: new Map(),
    casts: new Map(),
    targets: new Map(),
  }
  for (const g of damageTargets(f, r, to).groups) {
    skills.targets.set(g.key, {
      name: g.name,
      value: g.total,
      count: g.hits,
      targets: g.ids,
      first: g.first,
    })
  }
  const deaths: { name: string; t: number; damage: number; healing: number; shield: number }[] = []
  const health = bossHealth(f, r, to)
  let interrupts = 0,
    dispels = 0,
    absorbs = 0,
    shield = 0,
    mechanics = 0,
    bossCasts = 0
  const team = (id: string) =>
    r.actors.get(id)?.kind === 'player' ||
    r.actors.get(r.actors.get(id)?.owner || '')?.kind === 'player'
  for (let i = 0; i < f.events.length; i++) {
    const e = f.events[i]
    if (e.t > to) break
    const member = r.actors.get(e.dst)?.kind === 'player'
    const remember = (tab: AttemptTab, value: number) => {
      const key = e.spellId ? '#' + e.spellId : e.spell
      const map = skills[tab]
      const row = map.get(key) || {
        name: e.spell,
        id: e.spellId,
        value: 0,
        count: 0,
        targets: new Set<string>(),
        first: e.t,
      }
      row.count++
      row.value += value
      if (member) row.targets.add(e.dst)
      map.set(key, row)
    }
    if (e.taken) remember('taken', e.amount || 0)
    if (e.damage) shield += e.shield || 0
    if (team(e.src)) {
      if (e.kind === 'interrupt') interrupts++
      if (e.kind === 'dispel') dispels++
      if (e.kind === 'absorb' && team(e.dst)) absorbs += e.amount || 0
    }
    if (mechanicEvent(f, r, e)) {
      remember('mechanics', 1)
      mechanics++
    }
    if (e.kind === 'cast' && r.isBoss(e.src)) {
      remember('casts', 1)
      bossCasts++
    }
    if (member && e.kind === 'death') {
      const packet = deathPacket(f, e, 8, i)
      deaths.push({
        name: r.name(e.dst),
        t: e.t,
        damage: packet.damage,
        healing: packet.heal,
        shield: packet.absorb,
      })
    }
  }
  return {
    f,
    to,
    skills,
    deaths,
    bossHeals: health.events,
    players: r.team.map((a) => a.id),
    stats: {
      ...total,
      shield,
      bossDamage: health.damage,
      bossHealing: health.healed,
      bossNet: health.net,
      absorbs,
      mechanics,
      bossCasts,
      interrupts,
      dispels,
      deaths: deaths.length,
    },
  }
}
export type PullSnapshot = ReturnType<typeof snapshot>

// A single health bar would be misleading for simultaneous or successive
// bosses. Keep missing samples as gaps rather than inferring hp from damage.
const traceGap = 5
export function bossTrace(f: Fight, to: number) {
  const bosses = f.actors.filter((a) => a.kind === 'boss')
  if (bosses.length !== 1) return
  const points: Sample[] = []
  for (const s of bosses[0].samples) {
    if (s.t > to) break
    if (!(s.t >= 0 && s.max > 0 && Number.isFinite(s.max) && s.hp >= 0 && s.hp <= s.max)) continue
    const prev = points.at(-1)
    if (prev && prev.t > s.t) return
    if (prev?.t === s.t) points.pop()
    points.push(s)
  }
  if (!points.some((s, i) => i && s.t - points[i - 1].t <= traceGap)) return
  const low = points.reduce((min, s) => (s.hp / s.max < min.hp / min.max ? s : min))
  return { id: bosses[0].id, points, low, to }
}
export type BossTrace = NonNullable<ReturnType<typeof bossTrace>>

export function bossReading(trace: BossTrace, t: number) {
  if (t > trace.to) return
  const s = trace.points[atOrBefore(trace.points, t)]
  if (s && t - s.t <= traceGap) return s
}

/** Normalized SVG coordinates. Preserve both extremes in each column so
 * short healing spikes survive downsampling even on long encounters. */
export function tracePath(trace: BossTrace, end: number, width: number, height: number) {
  const draw: string[] = []
  const p = trace.points
  const x = (i: number) => (p[i].t / end) * width
  const y = (i: number) => (1 - p[i].hp / p[i].max) * height
  for (let i = 0; i < p.length; ) {
    const start = i,
      column = Math.floor(x(i))
    let lo = i,
      hi = i
    i++
    while (i < p.length && Math.floor(x(i)) === column && p[i].t - p[i - 1].t <= traceGap) {
      if (y(i) < y(lo)) lo = i
      if (y(i) > y(hi)) hi = i
      i++
    }
    for (const j of new Set([start, Math.min(lo, hi), Math.max(lo, hi), i - 1])) {
      const move = !j || p[j].t - p[j - 1].t > traceGap
      draw.push((move ? 'M' : 'L') + x(j).toFixed(2) + ' ' + y(j).toFixed(2))
    }
  }
  return draw.join('')
}

export function compareAttempts(a: Fight, b: Fight, common: boolean, hidden: boolean) {
  const end = Math.min(a.duration, b.duration)
  const first = snapshot(a, common ? end : a.duration, hidden)
  const second = snapshot(b, common ? end : b.duration, hidden)
  const players = new Set(first.players)
  return { first, second, shared: second.players.filter((id) => players.has(id)).length }
}
export function difference(a: PullSnapshot, b: PullSnapshot, tab: AttemptTab) {
  const left = a.skills[tab],
    right = b.skills[tab]
  return [...new Set([...left.keys(), ...right.keys()])]
    .map((key) => {
      const x = left.get(key),
        y = right.get(key)
      return {
        key,
        name: x?.name || y?.name || key,
        x,
        y,
        delta: (x?.value || 0) - (y?.value || 0),
      }
    })
    .sort(
      (m, n) =>
        Math.abs(n.delta) - Math.abs(m.delta) ||
        Math.max(n.x?.value || 0, n.y?.value || 0) - Math.max(m.x?.value || 0, m.y?.value || 0),
    )
}
