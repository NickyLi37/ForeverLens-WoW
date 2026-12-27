import { shielder, strays, type Fight, type Metric } from './model.ts'
import type { Roster } from './analysis.ts'
import { raidName, raidTheme } from './art.ts'
import { spansFor } from './auras.ts'
import { catalog, identifyBoss, raidZones, type CatalogEntry } from './catalog.ts'

/** A bookmark into a private offline report never needs a file name or player GUID. */
export function reportLocation(fights: Fight[], hash: string) {
  if (!hash.startsWith('#')) return
  const params = new URLSearchParams(hash.slice(1))
  const started = params.get('fight')
  const view = params.get('view') || 'summary'
  if (!started || params.getAll('fight').length !== 1 || params.getAll('view').length > 1) return
  const matches = fights.filter((f) => f.started === started)
  if (matches.length !== 1) return
  const f = matches[0]
  if (view === 'enemies') {
    if (params.has('member')) return
    return { id: f.id, view: 'summary', section: view, who: undefined, time: undefined } as const
  }
  if (view === 'supplies' || view === 'mana' || view === 'casts') {
    const raw = params.get('member')
    let who: string | undefined
    if (raw !== null) {
      if (!/^[1-9]\d?$/.test(raw) || params.getAll('member').length !== 1) return
      who = f.actors.filter((a) => a.kind === 'player')[Number(raw) - 1]?.id
      if (!who) return
    }
    return { id: f.id, view: 'summary', section: view, who, time: undefined } as const
  }
  if (
    view !== 'night' &&
    view !== 'summary' &&
    view !== 'battle' &&
    view !== 'compare' &&
    view !== 'review'
  )
    return
  const t = params.get('at')
  const time =
    view === 'battle' && t && /^\d+(?:\.\d+)?$/.test(t) && Number.isFinite(Number(t))
      ? Math.min(f.duration, Number(t))
      : undefined
  return { id: f.id, view, time } as const
}

export function chooseDefault(list: Fight[]) {
  const byTime = [...list].sort((a, b) => b.started.localeCompare(a.started))
  const raid = byTime.filter((f) => raidTheme(f) !== 'neutral')
  return (
    raid.find((f) => f.result === 'kill') ||
    byTime.find((f) => f.result === 'kill') ||
    byTime.find((f) => f.result !== 'pack' && f.duration > 2) ||
    byTime[0]
  )
}
/** The fight a log is opened for: the last boss pull. A pull reset at once does not count. */
export function lastBoss(list: Fight[]) {
  return list.reduce<Fight | undefined>(
    (last, f) =>
      f.result === 'pack' || f.duration <= 2 || (last && last.started >= f.started) ? last : f,
    undefined,
  )
}
export function groupsFor(f: Fight, all: Fight[]) {
  const groups = new Map<string, Fight[]>()
  const zone = raidName(f)
  for (const x of all) {
    if (x.result === 'pack' || raidName(x) !== zone) continue
    const key = String(identifyBoss(x)?.encounter || x.encounter || x.name)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(x)
  }
  return Array.from(groups.values(), (group) =>
    [...group].sort((a, b) => a.started.localeCompare(b.started)),
  ).sort((a, b) => a[0].started.localeCompare(b[0].started))
}
export type BossRow = {
  boss?: CatalogEntry
  pulls: Fight[]
  state: 'kill' | 'wipe' | 'partial' | 'untried'
}

// Catalog slots are presentation only. Never synthesize a fight for an empty slot.
// Retain unrecognized log entries without changing a known raid's denominator.
export function bossDirectory(zone: string, fights: Fight[]) {
  const inZone = fights.filter((f) => raidName(f) === zone)
  const groups = inZone.length ? groupsFor(inZone[0], inZone) : []
  const raid = raidZones.includes(zone)
  const byId = new Map<number, Fight[]>()
  const other: BossRow[] = []
  function row(pulls: Fight[], boss?: CatalogEntry): BossRow {
    const state = !pulls.length
      ? 'untried'
      : pulls.some((p) => p.result === 'kill')
        ? 'kill'
        : pulls.some((p) => p.result === 'wipe')
          ? 'wipe'
          : 'partial'
    return { boss, pulls, state }
  }
  for (const g of groups) {
    const boss = identifyBoss(g[0])
    if (raid && boss?.zone === zone) byId.set(boss.encounter, g)
    else other.push(row(g, boss))
  }
  const rows = raid
    ? catalog.filter((b) => b.zone === zone).map((b) => row(byId.get(b.encounter) || [], b))
    : other
  const wins = rows.filter((r) => r.state === 'kill').length
  const tried = rows.filter((r) => r.state !== 'untried').length
  return {
    zone,
    raid,
    rows,
    other: raid ? other : [],
    wins,
    tried,
    chosen: inZone.length ? chooseDefault(inZone) : undefined,
  }
}

export function instanceDirectory(all: Fight[]) {
  const zones = new Map<string, Fight[]>(raidZones.map((name) => [name, []]))
  for (const f of all) {
    const name = raidName(f)
    if (!zones.has(name)) zones.set(name, [])
    zones.get(name)!.push(f)
  }
  return Array.from(zones, ([name, fights]) => bossDirectory(name, fights))
}
export type DamageTarget = {
  key: string
  name: string
  boss: boolean
  ids: Set<string>
  total: number
  hits: number
  first: number
}

/** Group repeated spawns, without merging a boss and an add that share a name. */
export function damageTargets(f: Fight, r: Roster, to = f.duration) {
  return targets(f, r, to)
}

/** Only enemies, never a player under mind control. Spawn order follows the
 * first recorded hit, even if a later spawn ultimately took more damage.
 * Two kinds of creature that share a name share the numbers too. */
export function monsterTargets(f: Fight, r: Roster, individual = false) {
  const ids = new Set(f.actors.filter((a) =>
    (a.kind === 'boss' || a.kind === 'enemy') && !a.id.startsWith('Player-')).map((a) => a.id))
  return targets(f, r, f.duration, ids, individual)
}

function targets(f: Fight, r: Roster, to: number, only?: Set<string>, individual = false) {
  const groups = new Map<string, DamageTarget>()
  const byId = new Map<string, DamageTarget>()
  const spawns = new Map<string, number>()
  let total = 0
  const kinds = new Map<DamageTarget, string>()
  for (const e of f.events) {
    if (e.t > to) break
    // A fully absorbed hit still contributes to the hit/crit denominator.
    // An instant-kill marker has no damage roll at all.
    if (!e.damage || e.amount == null || e.extra === '即死' || (only && !only.has(e.dst))) continue
    let target = byId.get(e.dst)
    if (!target) {
      const npc = /^(?:Creature|Vehicle)-/.test(e.dst) && e.dst.split('-')[5]
      const boss = r.isBoss(e.dst)
      const group = (boss ? 'boss:' : 'add:') + (npc || r.actors.get(e.dst)?.name || e.dst)
      const key = individual ? e.dst : group
      const name = r.name(e.dst)
      if (individual) spawns.set(name, (spawns.get(name) ?? 0) + 1)
      target = groups.get(key) || {
        key,
        name: name + (individual ? ' #' + spawns.get(name) : ''),
        boss,
        ids: new Set(),
        total: 0,
        hits: 0,
        first: e.t,
      }
      target.ids.add(e.dst)
      groups.set(key, target)
      byId.set(e.dst, target)
      if (npc) kinds.set(target, npc)
    }
    target.total += e.amount
    target.hits++
    total += e.amount
  }
  const list = [...groups.values()].sort((a, b) => b.total - a.total)
  const names = list.map((x) => x.name)
  for (const x of list)
    if (kinds.has(x) && names.indexOf(x.name) !== names.lastIndexOf(x.name))
      x.name += ' · NPC ' + kinds.get(x)
  return { total, groups: list }
}

/** Effective healing received by the boss can be attributed to a player in the log.
 * It must never count towards the player's raid healing. Damage a shield took never
 * reached the boss's health. */
export function bossHealth(f: Fight, r: Roster, to = f.duration) {
  let damage = 0,
    healed = 0
  const events: Fight['events'] = []
  for (const e of f.events) {
    if (e.t > to) break
    if (!e.amount || !r.isBoss(e.dst)) continue
    if (e.damage) damage += e.amount - (e.shield || 0)
    if (e.kind === 'heal') {
      events.push(e)
      healed += e.amount
    }
  }
  return { damage, healed, net: damage - healed, events }
}

/** Enemy shields that were hit, whatever the encounter: when each went up, how long it
 * held and who wore it down. */
export function enemyShields(f: Fight, r: Roster) {
  const hostile = (id: string) => ['boss', 'enemy'].includes(r.actors.get(id)?.kind || '')
  const hits = f.events.filter((e) => e.shield && hostile(e.dst))
  const spells = new Set(hits.map((e) => e.extraId))
  const shields = spansFor(f)
    .filter(({ begin }) => begin.spellId && spells.has(begin.spellId) && hostile(begin.dst))
    .map(({ begin, first, last, missingStart, finish }) => ({
      dst: begin.dst,
      spell: begin.spell,
      spellId: begin.spellId!,
      first,
      last,
      missingStart,
      left: finish?.left,
      broken: finish?.left === 0,
      total: 0,
      by: new Map<string, number>(),
    }))
  for (const e of hits) {
    let at = shields.find(
      (s) =>
        s.dst === e.dst && s.spellId === e.extraId && e.t >= s.first - 0.05 && e.t <= s.last + 0.05,
    )
    if (!at) {
      // Up since before the pull and still up at the end, so only the hits on it are logged.
      at = {
        dst: e.dst,
        spell: e.extra!,
        spellId: e.extraId!,
        first: 0,
        last: f.duration,
        missingStart: true,
        left: undefined,
        broken: false,
        total: 0,
        by: new Map(),
      }
      shields.push(at)
    }
    at.total += e.shield!
    if (e.damage) at.by.set(e.damage, (at.by.get(e.damage) || 0) + e.shield!)
    // Where the removal does not state the rest, only a last hit that partly goes through
    // shows a break. A shield that just runs out is often being hit at that moment too.
    if (at.left === undefined && e.amount! > e.shield! && Math.abs(e.t - at.last) <= 0.05)
      at.broken = true
  }
  return shields
    .sort((a, b) => a.first - b.first)
    .map((s) => ({ ...s, by: [...s.by].sort((a, b) => b[1] - a[1]) }))
}

/** What a member is ranked by. Shields a healer put up count next to his effective healing. */
export const contribution = (row: { total: number; shield: number }, m: Metric) =>
  row.total + (m === 'heal' ? row.shield : 0)

/** One row for each member, and one for the pets without an owner where they did something. */
export function teamProfile(f: Fight, r: Roster, m: Metric, target?: DamageTarget) {
  const duration = Math.max(0.001, f.duration)
  // Use equal intervals of at least two seconds when possible so a cast cadence is not mistaken for repeated downtime.
  const size = Math.min(130, Math.max(1, Math.floor(duration / 2)))
  const step = duration / size
  const samples = Array(size).fill(0) as number[]
  const stray = r.actors.get(strays)
  const rows = [...r.team, ...(stray ? [stray] : [])].map((actor) => ({
    actor,
    total: 0,
    crits: 0,
    hits: 0,
    boss: 0,
    excess: 0,
    peak: 0,
    // Healing: absorbs on friends. Damage: the part an enemy shield took.
    shield: 0,
    pet: 0,
  }))
  const byId = new Map(rows.map((a) => [a.actor.id, a]))
  let total = 0
  for (const e of f.events) {
    if (m === 'heal' && e.kind === 'absorb') {
      const who = byId.get(shielder(r.actors, e))
      if (who) who.shield += e.amount || 0
    }
    const id = e[m]
    if (!id) continue
    if (m === 'damage' && target && !target.ids.has(e.dst)) continue
    const row = byId.get(id)
    if (!row) continue
    const value = e.amount || 0
    total += value
    row.total += value
    if (e.extra !== '即死') row.hits++
    row.crits += Number(!!e.crit)
    if (m === 'damage' && e.src !== id) row.pet += value
    if (m === 'damage') row.shield += e.shield || 0
    if (r.isBoss(e.dst)) row.boss += value - (e.shield || 0)
    row.excess += e.excess || 0
    row.peak = Math.max(row.peak, value)
    samples[Math.max(0, Math.min(samples.length - 1, Math.floor(e.t / step)))] += value
  }
  const buckets = samples.map((x) => x / step)
  return {
    rows: rows
      .filter((row) => row.actor !== stray || contribution(row, m))
      .sort((a, b) => b.total - a.total),
    total,
    step,
    buckets,
    duration,
  }
}
