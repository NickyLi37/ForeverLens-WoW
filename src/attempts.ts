import changes from './guides/hotfixes.json' with { type: 'json' }
import { atOrBefore, mechanicEvent, roster, shortest, summarize } from './analysis.ts'
import { deathPacket } from './playerStats.ts'
import { bossHealth, damageTargets } from './summary.ts'
import { shielder, type Fight, type Sample } from './model.ts'

export { suspectedReset } from './analysis.ts'

export function isAttempt(f: Fight) {
  return f.result !== 'pack' && Number.isFinite(f.duration) && f.duration > 0 && f.events.length > 0
}

const copies = new WeakMap<Fight, { copy?: string }>()
/** The copy of the instance that a fight took place in. The server numbers it, and every creature
 * in it carries that number. A log without names does not. */
export function copyOf(f: Fight) {
  const known = copies.get(f)
  if (known) return known.copy
  const found = new Map<string, number>()
  for (const { id, kind } of f.actors) {
    if (kind !== 'enemy' && kind !== 'boss') continue
    const [, map = '0', copy = '0'] = /^(?:Creature|Vehicle)-\d+-\d+-(\d+)-(\d+)-/.exec(id) ?? []
    // Some creatures come along from outside, where the maps are 0 and 1.
    if (!+copy || (f.mapId ? +map !== f.mapId : +map < 2)) continue
    found.set(map + '-' + copy, (found.get(map + '-' + copy) ?? 0) + 1)
  }
  const [copy] = [...found].sort((a, b) => b[1] - a[1])[0] ?? []
  copies.set(f, { copy })
  return copy
}
function separate(a: Fight, b: Fight) {
  const x = copyOf(a), y = copyOf(b)
  return x && y && x !== y
}
function sameBoss(a: Fight, b: Fight) {
  if (a.result === 'pack' || b.result === 'pack') return false
  if (a.encounter && b.encounter) return a.encounter === b.encounter
  return a.zone === b.zone && a.name.trim() === b.name.trim()
}

/** The units a fight is recognized by: its bosses, or the enemies of a trash fight. */
function foes(f: Fight) {
  const kind = f.result === 'pack' ? 'enemy' : 'boss'
  return f.actors.filter((a) => a.kind === kind).map((a) => a.id)
}
const members = (f: Fight) => f.actors.filter((a) => a.kind === 'player').map((a) => a.id)
function shares(a: Fight, b: Fight, units: (f: Fight) => string[]) {
  const ids = new Set(units(a))
  return units(b).some((id) => ids.has(id))
}
const fallen = new WeakMap<Fight['events'], Map<string, number>>()
/** When each unit first died, in seconds of the fight. */
function diedAt({ events }: Fight) {
  let times = fallen.get(events)
  if (!times) {
    times = new Map()
    for (const e of events) if (e.kind === 'death' && !times.has(e.dst)) times.set(e.dst, e.t)
    fallen.set(events, times)
  }
  return times
}
const moment = (f: Fight) => Date.parse(f.started + 'Z')
/** Milliseconds from the start of a to the start of b, each by the clock of its own log. */
const lag = (a: Fight, b: Fight) => moment(b) - moment(a)
/** How far the clock of b runs ahead, by a creature that died in both. Each of them dies once. */
function lagByDeath(a: Fight, b: Fight) {
  const others = diedAt(b)
  for (const [id, t] of diedAt(a)) {
    const u = /^(Player|Pet)-/.test(id) ? undefined : others.get(id)
    if (u !== undefined) return lag(a, b) + Math.round((u - t) * 1000)
  }
}
/** Whether the same members died at the same second. Undefined where one log has no deaths. */
function diedAlike(a: Fight, b: Fight) {
  const until = Math.min(a.duration, b.duration)
  const [x, y] = [a, b].map(
    (f) => new Map([...diedAt(f)].filter(([id, t]) => id.startsWith('Player-') && t <= until)),
  )
  const both = [...x].filter(([id, t]) => Math.abs((y.get(id) ?? Infinity) - t) <= 1).length
  return x.size && y.size ? 2 * both >= Math.min(x.size, y.size) : undefined
}
const marked = (f: Fight) => f.result !== 'partial' && !f.inferred
/** Whether outcome and length allow one pull. A record without a marker may end early. */
function fits(a: Fight, b: Fight) {
  if (a.result !== b.result && a.result !== 'partial' && b.result !== 'partial') return false
  const longer = a.duration - b.duration
  return (marked(b) ? longer <= 1 : true) && (marked(a) ? longer >= -1 : true)
}

/**
 * Whether two records show one fight, logged by two members. `ahead` is how far the clock of b
 * runs ahead of a, in milliseconds, if that is known.
 *
 * A respawned boss is a new unit, and a creature dies once. That settles most pulls whatever the
 * clocks say. A boss that was reset alive keeps its id: then the time tells the pulls apart, or
 * else who died at which second. Where a log does not know the boss, a common member at the same
 * time will do, since nobody is in two pulls at once.
 */
export function duplicate(a: Fight, b: Fight, ahead?: number) {
  if (a.id === b.id) return true
  if (separate(a, b)) return false
  const trash = [a, b].filter((f) => f.result === 'pack').length
  // A log that was begun during a boss pull holds the rest of it as trash.
  if (trash === 1 ? a.file === b.file || !shares(a, b, foes) : !trash && !sameBoss(a, b))
    return false
  if (a.difficulty && b.difficulty && a.difficulty !== b.difficulty) return false
  const away = (lag(a, b) - (ahead ?? 0)) / 1000
  const overlap = (slack: number) => away < a.duration + slack && -away < b.duration + slack
  if (a.file !== b.file) {
    if (lagByDeath(a, b) !== undefined) return true
    if (!foes(a).length || !foes(b).length) return overlap(0) && shares(a, b, members)
    // Less than ten seconds between two blows never split a trash fight.
    if (trash && shares(a, b, foes)) return overlap(trash === 2 ? 10 : 0)
    if (shares(a, b, foes)) {
      // Both logs begin a boss pull at the same moment.
      if (Math.abs(away) <= (ahead === undefined ? 1 : 3)) return true
      const alike = diedAlike(a, b)
      if (!fits(a, b) || alike === false) return false
      if (Math.abs(away) <= 10) return true
      // Two attempts cannot overlap, and a boss is killed once.
      const settled = alike || (a.result === 'kill' && b.result === 'kill') || overlap(0)
      return ahead === undefined && settled
    }
  }
  // Any common unit tells records of the same moment.
  if (!(Math.abs(away) <= 1)) return false
  const units = new Set([...members(a), ...foes(a)])
  if (!units.size || !b.actors.length) return away === 0
  return b.actors.some((x) => units.has(x.id))
}
const tooShort = (f: Fight) => f.result !== 'kill' && f.duration < shortest
const grade = (f: Fight) => (!isAttempt(f) ? 0 : f.result === 'partial' ? 1 : f.inferred ? 2 : 3)
/** Whether a is the more complete record of the two. */
export function preferable(a: Fight, b: Fight) {
  return (
    (grade(a) - grade(b) ||
      Number(a.advanced) - Number(b.advanced) ||
      a.events.length - b.events.length ||
      Number(!!a.mana) - Number(!!b.mana)) > 0
  )
}

type Log = { file: string; fights: Fight[] }
type Pair = [a: Fight, b: Fight]
/** Records of two logs that have an enemy or an encounter in common, the earlier log first. */
function meetings(logs: Log[]) {
  const buckets = new Map<string | number, Fight[]>()
  for (const f of logs.flatMap((log) => log.fights))
    for (const key of [...foes(f), ...(f.result === 'pack' ? [] : [f.encounter || f.name])]) {
      const list = buckets.get(key)
      if (list) list.push(f)
      else buckets.set(key, [f])
    }
  const met = new Map<Fight, Set<Fight>>()
  for (const list of buckets.values())
    for (const [i, a] of list.entries())
      for (const b of list.slice(i + 1))
        if (a.file !== b.file && !separate(a, b)) met.set(a, (met.get(a) ?? new Set()).add(b))
  return [...met].flatMap(([a, list]) => [...list].map((b): Pair => [a, b]))
}
/** How far the clock of the second log runs ahead, by what both logs saw, and how sure that is. */
function clockLag(pairs: Pair[]): { lag: number; sure: number } | undefined {
  const boss = pairs.filter(([a, b]) => a.result !== 'pack' && shares(a, b, foes) && fits(a, b))
  const kills = boss.filter(([a, b]) => a.result === 'kill' && b.result === 'kill')
  const certain = [
    ...pairs.flatMap(([a, b]) => lagByDeath(a, b) ?? []),
    ...kills.map(([a, b]) => lag(a, b)),
  ].sort((x, y) => x - y)
  if (certain.length) return { lag: certain[certain.length >> 1], sure: 2 }
  const votes = boss.flatMap(([a, b]) => {
    const alike = diedAlike(a, b)
    // Two attempts on one boss never overlap, so clocks that nearly agree show one pull. A record
    // that was cut off has hardly another pull to belong to.
    const near = Math.abs(lag(a, b)) < 1000 * Math.min(a.duration, b.duration)
    const cut = !marked(a) || !marked(b)
    return alike === false ? [] : { lag: lag(a, b), weight: alike ? 2 : 1, near, cut }
  })
  const support = (x: { lag: number }) =>
    votes.reduce((n, v) => n + (Math.abs(v.lag - x.lag) <= 2000 ? v.weight : 0), 0)
  const [best] = votes.sort((x, y) => support(y) - support(x) || Math.abs(x.lag) - Math.abs(y.lag))
  // A single pair of wipes on the same boss may be two attempts. The same deaths, or a second
  // pair as far apart, say that they are not.
  if (best && support(best) > 1) return { lag: best.lag, sure: 1 }
  // The game was started again, and one player wrote both logs by one clock. A pull that was cut
  // off with the first log is not the next one on that boss.
  if (pairs.some(([a, b]) => a.recorder && a.recorder === b.recorder)) return { lag: 0, sure: 1 }
  if (best && (best.near || (votes.length === 1 && best.cut))) return { lag: best.lag, sure: 0 }
  if (pairs.some(([a, b]) => duplicate(a, b))) return { lag: 0, sure: 0 }
}
/** How far each clock runs ahead of the others it can be compared with, in milliseconds. */
function compareClocks(logs: Log[], pairs: Pair[]) {
  const clocks = new Map(logs.map(({ file }) => [file, { group: file, ahead: 0 }]))
  const byLogs = new Map<string, Pair[]>()
  for (const pair of pairs) {
    const key = JSON.stringify(pair.map((f) => f.file))
    const list = byLogs.get(key)
    if (list) list.push(pair)
    else byLogs.set(key, [pair])
  }
  const known = [...byLogs.values()].flatMap((list) => {
    const found = clockLag(list)
    return found ? { ...found, logs: list[0].map((f) => clocks.get(f.file)!) } : []
  })
  // Two logs that share no fight are still compared through a third one, by the surest way.
  for (const { lag, logs: pair } of known.sort((p, q) => q.sure - p.sure)) {
    const [x, { group, ahead }] = pair
    if (group === x.group) continue
    for (const clock of clocks.values())
      if (clock.group === group) {
        clock.group = x.group
        clock.ahead += x.ahead + lag - ahead
      }
  }
  return clocks
}

const originals = new WeakMap<Fight, Fight>()
const moved = new WeakMap<Fight, Fight>()
/** The record as its log holds it. A fight of another log may be shown by the clock of the first. */
export const recordOf = (f: Fight) => originals.get(f) ?? f
function startAt(f: Fight, started: string) {
  if (started === f.started) return f
  let copy = moved.get(f)
  // A log that grows moves the clocks by a second at times. What the pages know about a fight
  // hangs on its object, so that one stays.
  if (!copy || Math.abs(Date.parse(copy.started + 'Z') - Date.parse(started + 'Z')) > 1500) {
    copy = { ...f, started }
    moved.set(f, copy)
    originals.set(copy, f)
  }
  return copy
}

/**
 * All fights of the loaded logs, newest first, each one once and by the clock of the first log.
 * `find` also accepts the id of a record that was left out and returns the one that stands for
 * it. `time` turns a time of any log into one of the first. A record that is `ruled` on is not
 * replaced by one of another log.
 */
export function foldPulls(logs: Log[], ruled?: (record: Fight) => boolean) {
  const all = logs.flatMap((log) => log.fights)
  const kept = new Map(all.map((f) => [f.id, f]))
  const pairs = logs.length > 1 ? meetings(logs) : []
  const clocks = compareClocks(logs, pairs)
  const between = (a: Fight, b: Fight) => {
    const [x, y] = [a, b].map((f) => clocks.get(f.file)!)
    return x.group === y.group ? y.ahead - x.ahead : undefined
  }
  const away = ([a, b]: Pair) => Math.abs(lag(a, b) - (between(a, b) ?? 0))
  const same = (a: Fight, b: Fight) => duplicate(a, b, between(a, b))
  const groups = new Map<Fight, Fight[]>()
  for (const [a, b] of pairs.filter((x) => same(...x)).sort((x, y) => away(x) - away(y))) {
    const x = groups.get(a) ?? [a],
      y = groups.get(b) ?? [b]
    // No log holds one boss pull twice.
    const twice = x.some(
      (f) => f.result !== 'pack' && y.some((g) => g.result !== 'pack' && g.file === f.file),
    )
    if (x === y || twice) continue
    const both = [...x, ...y]
    for (const f of both) groups.set(f, both)
  }
  // One log speaks for a group. The first one loaded keeps the word unless another tells clearly
  // more, so that an evening does not jump between two logs over a handful of events.
  const sum = (list: Fight[], value: (f: Fight) => number) => list.reduce((n, f) => n + value(f), 0)
  const fuller = (x: Fight[], y: Fight[]) => {
    const by =
      sum(x, grade) - sum(y, grade) ||
      Number(x.every((f) => f.advanced)) - Number(y.every((f) => f.advanced))
    if (by) return by > 0
    const a = sum(x, (f) => f.events.length), b = sum(y, (f) => f.events.length)
    // Re-importing a pre-1.4 report under a different file name can add mana
    // evidence without changing the combat-event count. Keep explicit rulings.
    return a > b * 1.1 || (a === b && x.every((f) => f.mana) && y.some((f) => !f.mana))
  }
  const byLog = (list: Fight[]) =>
    logs.map((log) => list.filter((f) => f.file === log.file)).filter((part) => part.length)
  const speaker = (lists: Fight[][]) =>
    lists.find((list) => ruled && list.some(ruled)) ??
    lists.reduce((x, y) => (fuller(y, x) ? y : x))
  // Bosses that are fought at the same time share their events, and no two clocks agree to the
  // millisecond. Taken from two logs, such pulls would count a blow twice.
  const bouts = new Map([...groups.values()].map((group) => [group, [group]]))
  for (const log of logs.length > 1 ? logs : []) {
    let open: Fight[][] = [],
      until = -Infinity
    const pulls = log.fights.filter((f) => f.result !== 'pack')
    for (const f of pulls.sort((a, b) => moment(a) - moment(b))) {
      const group = groups.get(f) ?? [f]
      const bout = bouts.get(group) ?? [group]
      if (moment(f) >= until) open = bout
      else if (bout !== open) open.push(...bout)
      for (const part of bout) bouts.set(part, open)
      until = Math.max(until, moment(f) + f.duration * 1000)
    }
  }
  for (const bout of new Set(bouts.values())) {
    const records = bout.flat()
    // One log speaks for all of them where it holds them all and every record ruled on.
    const able = byLog(records).filter(
      (list) =>
        bout.every((group) => group.some((f) => list.includes(f))) &&
        records.every((f) => !ruled?.(f) || list.includes(f)),
    )
    const chosen = able.length ? speaker(able) : undefined
    for (const group of bout) {
      const best = chosen ? group.filter((f) => chosen.includes(f)) : speaker(byLog(group))
      for (const f of group)
        if (!best.includes(f)) kept.set(f.id, best.find((k) => same(k, f)) ?? best[0])
    }
  }
  const time = (file: string, at: string) => {
    const clock = clocks.get(file)
    const first = [...clocks.values()].find((c) => c.group === clock?.group)
    const ahead = clock && first ? clock.ahead - first.ahead : 0
    // Two clocks that agree to about a second need no correction.
    if (Math.abs(ahead) < 2000) return at
    const ms = Date.parse(at + 'Z') - Math.round(ahead / 1000) * 1000
    return new Date(ms).toISOString().slice(0, -1)
  }
  const show = (f: Fight) => startAt(f, time(f.file, f.started))
  return {
    fights: all
      .filter((f) => kept.get(f.id) === f)
      .map(show)
      .sort((a, b) => b.started.localeCompare(a.started)),
    find: (id = '') => {
      const f = kept.get(id)
      return f && show(f)
    },
    time,
  }
}

export function candidates(f: Fight, all: Fight[]) {
  let duplicates = 0
  const group: Fight[] = []
  for (const target of all) {
    if (target.id === f.id || !sameBoss(f, target)) continue
    if (duplicate(f, target, 0)) {
      duplicates++
      continue
    }
    const existing = group.findIndex((g) => duplicate(g, target, 0))
    if (existing < 0) group.push(target)
    else {
      duplicates++
      if (preferable(target, group[existing])) group[existing] = target
    }
  }
  const list = group.filter(isAttempt).sort((a, b) => b.started.localeCompare(a.started))
  const priority = (t: Fight) =>
    Number(tooShort(t)) * 8 +
    Number(t.result === 'partial') * 4 +
    Number(t.difficulty !== f.difficulty) * 2 +
    Number(t.size !== f.size)
  const distance = (t: Fight) => Math.abs(Date.parse(t.started + 'Z') - Date.parse(f.started + 'Z'))
  const reference = list
    .slice()
    .sort((a, b) => priority(a) - priority(b) || distance(a) - distance(b))[0]
  return { list, duplicates, skipped: group.length - list.length, reference }
}

/**
 * The last attempt on the same boss before this one that lasted long enough to compare.
 * An unfinished recording or another difficulty only counts when there is nothing else.
 */
export function previousAttempt(f: Fight, all: Fight[]) {
  if (!isAttempt(f) || tooShort(f)) return
  const unlike = (g: Fight) =>
    Number(g.result === 'partial') * 2 + Number(g.difficulty !== f.difficulty)
  return candidates(f, all)
    .list.filter((g) => g.started < f.started && !tooShort(g))
    .sort((a, b) => unlike(a) - unlike(b))[0]
}

/** Official hotfixes that changed what a boss does. `before` is the last day without it. Only
 * changes whose day is documented belong here, see docs/REVIEW.md. */
const hotfixes = changes as { encounter: number; before: string; text: [string, string] }[]
/** What a hotfix changed on this boss between the two pulls. */
export function hotfixBetween(a: Fight, b: Fight) {
  const days = [a, b].map((f) => f.started.slice(0, 10)).sort()
  return hotfixes.find(
    (h) => h.encounter === a.encounter && days[0] <= h.before && days[1] > h.before,
  )?.text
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
    }
    if (shielder(r.actors, e)) absorbs += e.amount || 0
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
    r,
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
