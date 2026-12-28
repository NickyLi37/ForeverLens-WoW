import type { Actor, Fight, LogEvent } from './model.ts'
import {
  canUseItem,
  flaskSeconds,
  isFlask,
  isFlaskActivation,
  periodicManaItems,
  prepSeconds,
  supplyAliases,
  supplyInfo,
  supplyKinds,
  supplyName,
  type SupplyKind,
} from './supplyCatalog.ts'
import { clock } from './analysis.ts'

export type Status = 'opening' | 'applied' | 'partial'
type Opening = {
  id: number
  kind: SupplyKind
  origin: 'snapshot' | 'aura' | 'previous'
  seen: number
  stacks: number
  caster?: string
  until?: number
}
export type SupplyBuff = {
  id: number
  kind: SupplyKind
  status: Status
  origin?: Opening['origin']
  until?: number
  caster?: string
  seen: number
  stacks?: number
  ranges: { first: number; last: number; start?: LogEvent; stop?: LogEvent }[]
  duration: number
  removed?: number
}
export type ItemUse = {
  who: string
  id: number
  kind: SupplyKind
  t: number
  evidence: 'cast' | 'effect' | 'prep'
  heal?: number
  overheal?: number
  resource?: number
  power?: number
  /** Periodic mana receipts linked to this use, including ticks lost to the cap. */
  ticks?: number
  waste?: number
  cost?: number
  end?: number
}
export type MemberSupplies = { actor: Actor; buffs: SupplyBuff[]; uses: ItemUse[] }
const teamKinds = ['flask', 'elixir', 'food', 'world', 'team'] as const
/** Nobody keeps a world buff in a recorded raid. There the kind shows only when a member has one. */
export const kindsOf = (f: Fight, rows: MemberSupplies[]) =>
  teamKinds.filter(
    (kind) =>
      kind !== 'world' ||
      f.size <= 5 ||
      rows.some((row) => row.buffs.some((b) => b.kind === kind)),
  )
export const boostKinds: SupplyKind[] = [
  'flask',
  'elixir',
  'food',
  'world',
  'team',
  'tonic',
  'scroll',
  'xp',
  'meal',
]
export const useGroups = {
  burst: ['burst', 'mending'],
  mana: ['mana'],
  health: ['health', 'both'],
  rune: ['rune'],
  flask: ['flask'],
  utility: ['stone', 'gem', 'defense', 'gear', 'elixir', 'tonic', 'other'],
} as const
export type UseGroup = keyof typeof useGroups
export function useGroup(kind: SupplyKind): UseGroup {
  return (
    (Object.keys(useGroups) as UseGroup[]).find((k) =>
      (useGroups[k] as readonly string[]).includes(kind),
    ) ?? 'utility'
  )
}
export const timeLabel = (t: number, full = false) => (t < 0 ? '−' : '') + clock(Math.abs(t), full)
const expiry = (t: number) => Math.round((t + flaskSeconds) * 1000) / 1000

function priorFlask(a: Actor) {
  const prior = a.flaskAtPull
  return prior &&
    isFlask(prior.spell) &&
    (!prior.caster || prior.caster === a.id) &&
    (prior.origin === 'aura' || prior.origin === 'previous') &&
    prior.seen >= -flaskSeconds &&
    prior.seen <= 0 &&
    prior.until > 0 &&
    prior.until <= flaskSeconds
    ? prior
    : undefined
}

/** Raw snapshot first. Fill only a missing flask from an earlier aura in this recording. */
export function openingBoosts(a: Actor): Opening[] {
  const prior = priorFlask(a)
  const boosts: Opening[] = []
  for (const { spell: id, stacks, caster } of a.opening ?? []) {
    const kind = supplyInfo(id)?.[0] ?? 'passive'
    if (kind === 'flask' && caster && caster !== a.id) continue
    let until: number | undefined
    if (kind === 'flask') {
      // A snapshot can confirm a cast whose APPLIED line never arrived.
      // It cannot reset a previously established expiration.
      until = prior?.spell === id ? prior.until : flaskSeconds
      for (const use of a.prep ?? [])
        if (use.spell === id && use.end == null && use.t > -flaskSeconds && use.t <= 0)
          until = expiry(use.t)
    }
    boosts.push({
      id,
      kind,
      origin: 'snapshot',
      stacks,
      seen: 0,
      caster,
      ...(until != null ? { until } : {}),
    })
  }
  if (prior && !boosts.some((b) => b.kind === 'flask'))
    boosts.push({
      id: prior.spell,
      kind: 'flask',
      origin: prior.origin,
      stacks: 1,
      seen: prior.seen,
      until: prior.until,
      caster: prior.caster,
    })
  return boosts
}

export function buffEvidence(b: SupplyBuff, en: boolean) {
  if (b.status !== 'opening') {
    const state = b.status === 'applied' ? ['战中获得', 'Gained'] : ['仅见变化', 'Partial']
    return state[+en] + ' ' + clock(b.seen)
  }
  if (!b.origin || b.origin === 'snapshot') return en ? 'Pull snapshot' : '开战快照'
  const source =
    b.origin === 'aura' ? ['战前光环', 'Pre-pull aura'] : ['此前快照', 'Prior snapshot']
  const when =
    b.seen === 0 ? (en ? '(same millisecond)' : '（与开怪同毫秒）') : timeLabel(b.seen, true)
  return source[+en] + ' ' + when + (en ? ' · Inferred at pull' : ' · 推定开场')
}

export function openingRoster(rows: MemberSupplies[], group: SupplyKind) {
  return rows.filter(
    (m) => m.actor.opening || m.buffs.some((b) => b.kind === group && b.status === 'opening'),
  )
}
export function openingCount(rows: MemberSupplies[], group: SupplyKind) {
  return rows.filter((m) => m.buffs.some((b) => b.kind === group && b.status === 'opening')).length
}
type Tracked = MemberSupplies & {
  effects: Map<number, SupplyBuff>
  active: Map<number, { first: number; until?: number; observed?: LogEvent; start?: LogEvent }>
  usesById: Map<number, ItemUse[]>
  signals: Map<number, LogEvent[]>
}
const memo = new WeakMap<Fight, MemberSupplies[]>()
/**
 * Only self-use signals are eligible. The log can put the heal, damage cost or
 * power gain before CAST_SUCCESS in the same packet. Prefer the cast's time.
 * A refresh, removal, periodic tick or someone else's cast is never a new use.
 */
export function teamSupplies(f: Fight): MemberSupplies[] {
  const cached = memo.get(f)
  if (cached) return cached
  const roster = new Map<string, Tracked>()
  function item(m: Tracked, id: number, t: number, evidence: ItemUse['evidence']) {
    const use: ItemUse = { who: m.actor.id, id, kind: supplyInfo(id)![0], t, evidence }
    const list = m.usesById.get(id) || []
    list.push(use)
    m.usesById.set(id, list)
    m.uses.push(use)
    return use
  }
  function end(m: Tracked, b: SupplyBuff, t: number, stop?: LogEvent) {
    const interval = m.active.get(b.id)
    if (!interval) return
    const last = Math.min(f.duration, t, interval.until ?? Infinity)
    if (last > interval.first)
      b.ranges.push({
        first: interval.first,
        last,
        ...(interval.start ? { start: interval.start } : {}),
        ...(stop && (stop.t === last || stop.kind === 'remove' || stop.kind === 'dispel')
          ? { stop }
          : {}),
      })
    m.active.delete(b.id)
  }
  function remove(m: Tracked, b: SupplyBuff, e: LogEvent) {
    end(m, b, e.t, e)
    b.removed ??= e.t
    // Resolve in log order. A new cast later in the same millisecond must
    // not be paired with an earlier removal of the old flask.
    const use = m.usesById.get(b.id)?.at(-1)
    if (use && use.t <= e.t) use.end ??= e.t
  }
  function replaceFlask(m: Tracked, e: LogEvent) {
    for (const id of m.active.keys()) {
      const other = m.effects.get(id)!
      if (other.kind === 'flask' && id !== e.spellId) end(m, other, e.t, e)
    }
  }
  function observeFlask(m: Tracked, b: SupplyBuff, e: LogEvent, cast?: number) {
    // A repeated activation alone cannot reset a known expiration. A fresh
    // cast and a matching activation, in either order, can start a new span.
    const previous = m.active.get(b.id)
    if (cast != null && previous?.until != null && previous.until <= e.t) end(m, b, e.t)
    const interval = m.active.get(b.id) ?? { first: e.t, until: expiry(e.t), start: e }
    interval.observed = e
    if (cast != null) interval.until = expiry(cast)
    if (!interval.start && !e.t && e.src && !b.caster) b.caster = e.src
    m.active.set(b.id, interval)
  }
  for (const a of f.actors) {
    if (a.kind !== 'player') continue
    const m: Tracked = {
      actor: a,
      buffs: [],
      uses: [],
      effects: new Map(),
      active: new Map(),
      usesById: new Map(),
      signals: new Map(),
    }
    roster.set(a.id, m)
    for (const boost of openingBoosts(a)) {
      m.effects.set(boost.id, { ...boost, status: 'opening', ranges: [], duration: 0 })
      m.active.set(boost.id, { first: 0, until: boost.until })
    }
    for (const e of a.prep ?? []) {
      if (
        e.t <= 0 &&
        e.t >= -prepSeconds(e.spell) &&
        canUseItem(e.spell) &&
        !m.uses.some((v) => v.id === e.spell && v.t === e.t)
      ) {
        const use = item(m, e.spell, e.t, 'prep')
        if (e.end != null && e.end >= e.t && e.end <= 0) use.end = e.end
      }
    }
  }
  // A dispel can remove a single dose. The dose change may occur on either
  // side of the dispel within one packet; it is not a full removal.
  const reduced = new Set<string>()
  for (const e of f.events)
    if (e.kind === 'buff' && e.stackDown) reduced.add([e.dst, e.spellId, e.t].join('|'))
  for (const e of f.events) {
    const id = e.spellId
    if (e.t < 0 || e.t > f.duration) continue
    if (e.kind === 'death') {
      const target = roster.get(e.dst)
      if (target)
        for (const key of target.active.keys()) {
          const b = target.effects.get(key)!
          if (b.kind !== 'flask' && b.kind !== 'passive') end(target, b, e.t, e)
        }
      continue
    }
    if (e.kind === 'dispel' && e.aura === 'buff' && e.extraId) {
      const target = roster.get(e.dst)
      const b = target?.effects.get(e.extraId)
      if (
        target &&
        b &&
        b.kind !== 'passive' &&
        (b.kind === 'flask' || !reduced.has([e.dst, e.extraId, e.t].join('|')))
      )
        remove(target, b, e)
      continue
    }
    if (!id) continue
    const meta = supplyInfo(id)
    if (!meta) continue
    if (e.kind === 'cast' && canUseItem(id) && (!e.dst || e.src === e.dst)) {
      const m = roster.get(e.src)
      if (m && m.usesById.get(id)?.at(-1)?.t !== e.t) {
        item(m, id, e.t, 'cast')
        if (meta[0] === 'flask') {
          replaceFlask(m, e)
          const interval = m.active.get(id)
          const observed = interval?.observed
          if (observed && e.t - observed.t <= 0.75)
            observeFlask(m, m.effects.get(id)!, observed, e.t)
          else if (interval && !interval.start) {
            // An APPLIED packet just before ENCOUNTER_START can be paired
            // with a successful cast just after it.
            const prior = priorFlask(m.actor)
            if (prior?.origin === 'aura' && prior.spell === id && e.t - prior.seen <= 0.75)
              interval.until = expiry(e.t)
          }
        }
      }
    }
    const m = roster.get(e.dst)
    if (!m) continue
    if (e.kind === 'buff' || (e.kind === 'remove' && e.aura !== 'debuff')) {
      if (meta[0] === 'flask' && e.kind === 'buff' && !isFlaskActivation(e)) continue
      const had = m.effects.get(id)
      const fresh = e.kind === 'buff' && !e.stackDown && !e.extra
      if (had || boostKinds.includes(meta[0])) {
        const b: SupplyBuff = had ?? {
          id,
          kind: meta[0],
          status: fresh ? 'applied' : 'partial',
          seen: e.t,
          ranges: [],
          duration: 0,
        }
        if (e.kind === 'remove') {
          remove(m, b, e)
        } else {
          if (b.kind === 'flask') {
            replaceFlask(m, e)
            const cast = m.usesById.get(id)?.at(-1)
            observeFlask(
              m,
              b,
              e,
              cast && cast.end == null && e.t - cast.t <= 0.75 ? cast.t : undefined,
            )
          } else if (!m.active.has(id)) m.active.set(id, { first: e.t, start: e })
          if (fresh && b.status === 'partial') {
            b.status = 'applied'
            b.seen = e.t
          }
          delete b.removed
        }
        m.effects.set(id, b)
      }
    }
    // A flask is counted only when the player successfully casts it. Its aura
    // and any incidental effects can establish coverage, never an extra use.
    if (
      !canUseItem(id) ||
      meta[0] === 'flask' ||
      e.periodic ||
      e.stackDown ||
      (e.src && e.src !== e.dst)
    )
      continue
    if (
      e.kind === 'heal' ||
      (e.kind === 'damage' && meta[0] === 'rune') ||
      (e.kind === 'buff' && !e.extra) ||
      (e.kind === 'remove' && e.aura === 'buff')
    ) {
      const list = m.signals.get(id) || []
      list.push(e)
      m.signals.set(id, list)
    }
  }
  const nearby = (m: Tracked, id: number, t: number) => {
    let match: ItemUse | undefined
    for (const hit of m.usesById.get(id) ?? []) {
      const delay = Math.abs(hit.t - t)
      if (delay <= 0.75 && (!match || delay < Math.abs(match.t - t))) match = hit
    }
    return match
  }
  const signal = (m: Tracked, id: number, t: number) => nearby(m, id, t) ?? item(m, id, t, 'effect')
  const seenPower = new Set<string>()
  for (const e of f.restores ?? []) {
    const m = roster.get(e.who)
    if (!m || !canUseItem(e.spell) || isFlask(e.spell) || e.t < 0 || e.t > f.duration) continue
    const key = [e.who, e.spell, e.t, e.power].join('|')
    if (seenPower.has(key)) continue
    seenPower.add(key)
    const use = signal(m, e.spell, e.t)
    use.power = e.power
    use.resource = e.amount
    use.waste = e.waste
  }
  for (const m of roster.values()) {
    for (const [id, entries] of m.signals)
      for (const e of entries) {
        if (e.kind === 'remove') {
          const previous = m.usesById
            .get(id)
            ?.filter((x) => x.t <= e.t)
            .sort((a, b) => b.t - a.t)[0]
          if (previous && previous.end == null) previous.end = e.t
          continue
        }
        // Long-lived buffs and rune damage alone prove no time of ingestion.
        if (e.kind === 'buff' && boostKinds.includes(supplyInfo(id)![0])) continue
        if (e.kind === 'damage') {
          const use = nearby(m, id, e.t)
          if (use) use.cost = e.amount
          continue
        }
        if (
          e.kind === 'buff' &&
          m.actor.opening?.some((a) => a.spell === id) &&
          e.t < 0.8 &&
          !m.usesById.get(id)?.some((u) => u.t >= 0 && u.t < 0.8)
        )
          continue
        const use = signal(m, id, e.t)
        if (e.kind === 'heal') {
          use.heal = e.amount
          use.overheal = e.excess
        }
      }
    m.uses.sort((a, b) => a.t - b.t)
    for (const b of m.effects.values()) {
      end(m, b, f.duration)
      b.duration = b.ranges.reduce((sum, r) => sum + r.last - r.first, 0)
      m.buffs.push(b)
    }
    m.buffs.sort(
      (a, b) => Number(b.status === 'opening') - Number(a.status === 'opening') || a.seen - b.seen,
    )
  }
  // A tick alone cannot establish that the item was used during this fight. Only link to a
  // recorded cast or application, within both its normal duration and any earlier removal.
  for (const g of f.mana ?? []) {
    if (!g.periodic || (g.src && g.src !== g.dst) || g.t < 0 || g.t > f.duration) continue
    const duration = periodicManaItems.get(g.spellId)
    if (!duration) continue
    let use: ItemUse | undefined
    for (const u of roster.get(g.dst)?.usesById.get(g.spellId) ?? []) {
      if (u.t <= g.t && (!use || u.t > use.t)) use = u
    }
    if (!use || g.t > use.t + duration + 0.25 || (use.end != null && g.t > use.end)) continue
    use.power = 0
    use.ticks = (use.ticks ?? 0) + 1
    use.resource = (use.resource ?? 0) + g.amount
    use.waste = (use.waste ?? 0) + g.waste
  }
  const rows = Array.from(roster.values(), ({ actor, uses, buffs }) => ({ actor, uses, buffs }))
  memo.set(f, rows)
  return rows
}
export function matchesSupply(id: number, raw: string) {
  const meta = supplyInfo(id)
  const terms = [
    id,
    supplyName(id, false),
    supplyName(id, true),
    ...(supplyAliases[id] ?? []),
    ...(meta ? supplyKinds[meta[0]] : []),
  ]
    .join(' ')
    .toLowerCase()
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((s) => (s.startsWith('#') ? s.slice(1) === String(id) : terms.includes(s)))
}
