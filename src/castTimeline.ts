import { spellAlias } from './locale.ts'
import { manaEvents } from './mana.ts'
import { autoShots, shielder, type Fight, type LogEvent } from './model.ts'
import { deathPacket } from './playerStats.ts'
import { deathTimeline } from './scene.ts'
import { traditional } from './traditional.ts'

/**
 * What became of a cast. `cut` was begun and never landed: its caster died, the fight ended, or
 * the log does not say, because it names the cancelled casts of its own recorder only.
 */
export type CastStatus =
  | 'cast'
  | 'instant'
  | 'channel'
  | 'failed'
  | 'interrupted'
  | 'cut'
  | 'summon'
  | 'mana'
  | 'auto'

export type CastSpan = {
  id: number
  src: string
  /** The unit the log names. Without one, or if a blow names its own caster, the first it hit. */
  dst: string
  spell: string
  spellId?: number
  /** From the start of the bar to the landing, for a channel to its last tick. */
  start: number
  end: number
  status: CastStatus
  /** The client's words for a cancelled cast, or the spell that interrupted it. */
  reason?: string
  cause?: 'died' | 'ended'
  /** Who interrupted it. */
  by?: string
  /** What it did to others. For damage that hit nobody but the caster, that damage. */
  amount?: number
  excess?: number
  periodic?: true
  /** The amount is healing or a shield, not damage. */
  mends?: true
  /** The damage hit the caster and nobody else. */
  self?: true
  /** What a blow at others also cost its caster. */
  hurt?: number
  crit?: boolean
  /** Everyone it reached, its own target first. The caster of a blow is not among them. */
  targets?: string[]
  /** Members its hit killed. */
  kills?: string[]
  /** The hits, heals and shields that came of it. */
  effects: LogEvent[]
}

export type FightCasts = {
  units: Map<string, CastSpan[]>
  /** The cast behind a hit or a heal. A proc has none. */
  source: Map<LogEvent, CastSpan>
  /** Units whose cancelled casts the log names. */
  told: Set<string>
}

export const landed = (s: CastSpan) =>
  s.status === 'cast' || s.status === 'instant' || s.status === 'channel'
/** Mana gains, auto shots and summons stand beside the casts and are none themselves. */
export const isCast = (s: CastSpan) =>
  s.status !== 'mana' && s.status !== 'auto' && s.status !== 'summon'
/** When it took effect. A channel does so from its first moment. */
export const landing = (s: CastSpan) => (s.status === 'channel' ? s.start : s.end)

// Spells that are held for seconds. The log writes them as landed at their start.
const held = new Set(
  '暴风雪 唤醒 精神鞭笞 苦修 宁静 飓风 火焰之雨 地狱烈焰 吸取生命 吸取法力 吸取灵魂 生命通道 乱射 奥术飞弹 精神控制'
    .split(' ')
    .flatMap((name) => [name, traditional(name), spellAlias(name)]),
)

// These lie on the ground until somebody steps on them, for a minute at most.
const laid = new Set(
  ['爆炸陷阱', '献祭陷阱'].flatMap((name) => [name, traditional(name), spellAlias(name)]),
)

/** What Hellfire and the traps do to others has a name of its own in the log. */
const without = (spell: string) => spell.replace(/效果$| Effect$/, '')

type Spell = { spell: string; spellId?: number }
const same = (a: Spell, b: Spell) =>
  a.spellId && b.spellId ? a.spellId === b.spellId : a.spell === b.spell
const spellKey = (e: Spell) => e.spellId ?? e.spell

/** How long each spell with a bar takes in this fight: the median of the casts nothing disturbed. */
function barTimes(f: Fight) {
  const open = new Map<string, LogEvent>()
  const times = new Map<string | number, number[]>()
  for (const e of f.events) {
    if (e.kind === 'failed') open.delete(e.src)
    else if (autoShots.has(e.spellId ?? 0)) continue
    else if (e.kind === 'start') open.set(e.src, e)
    else if (e.kind === 'cast') {
      const begun = open.get(e.src)
      if (!begun || !same(begun, e)) continue
      open.delete(e.src)
      const list = times.get(spellKey(e))
      if (list) list.push(e.t - begun.t)
      else times.set(spellKey(e), [e.t - begun.t])
    }
  }
  return new Map(
    [...times].map(([key, list]) => [key, list.sort((a, b) => a - b)[list.length >> 1]]),
  )
}

type Unit = {
  spans: CastSpan[]
  open?: CastSpan
  /** The cast before the open one. The log can write its landing after the next start. */
  passed?: CastSpan
  last: Map<string, CastSpan>
}

/** Pair starts, landings, failures and interrupts of every unit, and find what each cast did. */
export function fightCasts(f: Fight): FightCasts {
  const usual = barTimes(f)
  const told = new Set(f.events.filter((e) => e.kind === 'failed').map((e) => e.src))
  if (f.recorder) told.add(f.recorder)
  const units = new Map<string, Unit>()
  const unitOf = (id: string) => {
    let unit = units.get(id)
    if (!unit) units.set(id, (unit = { spans: [], last: new Map() }))
    return unit
  }
  let count = 0
  const add = (e: Pick<LogEvent, 't' | 'src' | 'dst' | 'spell' | 'spellId'>, status: CastStatus) => {
    const span: CastSpan = {
      id: ++count,
      src: e.src,
      dst: e.dst,
      spell: e.spell,
      ...(e.spellId ? { spellId: e.spellId } : {}),
      start: e.t,
      end: e.t,
      status,
      effects: [],
    }
    unitOf(e.src).spans.push(span)
    return span
  }
  const bar = (s: CastSpan) => usual.get(spellKey(s))
  // Being hit pushes a cast back, so it may take longer than it usually does.
  const canLand = (s: CastSpan, t: number) => t - s.start <= (bar(s) ? 1.5 * bar(s)! + 0.5 : 8)
  const drop = (unit: Unit, t: number, cause?: CastSpan['cause']) => {
    const cast = unit.open
    if (!cast) return
    unit.passed = cast
    unit.open = undefined
    if (cause && canLand(cast, t)) {
      cast.cause = cause
      cast.end = t
      return
    }
    if (told.has(cast.src)) cast.status = 'failed'
    // Nobody knows when it stopped, only that it cannot have run longer than a whole cast.
    cast.end = Math.min(t, cast.start + (bar(cast) ?? 1.5))
  }
  for (const e of f.events) {
    if (e.kind === 'start') {
      if (autoShots.has(e.spellId ?? 0)) continue
      const unit = unitOf(e.src)
      drop(unit, e.t)
      unit.open = add(e, 'cut')
    } else if (e.kind === 'cast') {
      if (autoShots.has(e.spellId ?? 0)) {
        add(e, 'auto')
        continue
      }
      const unit = unitOf(e.src)
      const begun = [unit.open, unit.passed].find((s) => s && same(s, e) && canLand(s, e.t))
      if (begun) {
        if (begun === unit.open) unit.open = undefined
        else unit.passed = undefined
        begun.status = 'cast'
        begun.end = e.t
        begun.dst = e.dst || begun.dst
        delete begun.reason
        delete begun.cause
        unit.last.set(e.spell, begun)
        continue
      }
      // The missiles of one channel land one by one, faster than anybody can cast.
      const run = unit.last.get(e.spell)
      if (
        run &&
        (held.has(e.spell) || run.status !== 'cast') &&
        e.t - run.end <= (held.has(e.spell) ? 1.2 : 0.8)
      ) {
        run.end = e.t
        if (e.dst) reach(run, e.dst)
        if (run.end - run.start > 0.3) run.status = 'channel'
      } else unit.last.set(e.spell, add(e, 'instant'))
    } else if (e.kind === 'failed') {
      const unit = unitOf(e.src)
      if (!unit.open || !same(unit.open, e)) continue
      drop(unit, e.t)
      const reason = e.extra ? { reason: e.extra } : {}
      Object.assign(unit.passed!, { status: 'failed', end: e.t, ...reason })
    } else if (e.kind === 'interrupt') {
      const unit = unitOf(e.dst)
      const spell = { spell: e.extra ?? '', spellId: e.extraId }
      // The failure of an interrupted cast can stand before its interrupt.
      const cast = [unit.open, unit.passed].find(
        (s) => s && (!e.extra || same(s, spell)) && (s === unit.open || e.t - s.end <= 0.5),
      )
      if (!cast && !e.extra) continue
      const span = cast ?? add({ t: e.t, src: e.dst, dst: '', ...spell }, 'interrupted')
      Object.assign(span, { status: 'interrupted', end: e.t, reason: e.spell, by: e.src })
      delete span.cause
      if (cast) unit.open = unit.passed = undefined
    } else if (e.kind === 'summon') add(e, 'summon')
    else if (e.kind === 'death' && units.has(e.dst)) drop(units.get(e.dst)!, e.t, 'died')
  }

  const ours = new Set(f.actors.filter((a) => a.kind === 'player' || a.kind === 'pet').map((a) => a.id))
  const aimed = new Set<CastSpan>()
  const landings = new Map<string, Map<string, { list: CastSpan[]; at: number }>>()
  for (const [id, unit] of units) {
    drop(unit, f.duration, 'ended')
    // A totem has a cast and a summon of the same name. The cast says it all.
    unit.spans = unit.spans.filter(
      (s) =>
        s.status !== 'summon' ||
        !unit.spans.some((c) => landed(c) && c.spell === s.spell && Math.abs(c.end - s.end) <= 0.5),
    )
    const spells = new Map<string, { list: CastSpan[]; at: number }>()
    for (const s of unit.spans) {
      if (s.dst && ours.has(s.src) !== ours.has(s.dst)) aimed.add(s)
      if (landed(s) || s.status === 'auto') {
        const row = spells.get(s.spell)
        if (row) row.list.push(s)
        else spells.set(s.spell, { list: [s], at: -1 })
      }
    }
    for (const { list } of spells.values()) list.sort((a, b) => landing(a) - landing(b))
    landings.set(id, spells)
  }

  const source = new Map<LogEvent, CastSpan>()
  // Consecration, seals and shields put an aura on their caster. As long as it is there, the damage
  // of the same name comes from that cast.
  const worn = new Map<CastSpan, number>()
  const cursed = new Map<CastSpan, string>()
  for (const e of f.events) {
    const hit = e.kind === 'heal' || e.kind === 'damage' || e.kind === 'absorb'
    if (!hit && e.kind !== 'dispel' && e.kind !== 'buff' && e.kind !== 'debuff' && e.kind !== 'remove')
      continue
    const spells = landings.get(e.src)
    const name = spells?.has(e.spell) ? e.spell : without(e.spell)
    const row = spells?.get(name)
    if (!row) continue
    const { list } = row
    while (row.at + 1 < list.length && landing(list[row.at + 1]) <= e.t + 0.05) row.at++
    if (row.at < 0) continue
    let cast: CastSpan | undefined = list[row.at]
    if (e.dst === e.src && same(cast, e)) {
      if (e.kind === 'buff') worn.set(cast, Infinity)
      // The aura of the cast before it can end with this one.
      else if (e.kind === 'remove' && worn.has(cast) && e.t - cast.end > 0.1) worn.set(cast, e.t)
    }
    // Drained life ticks every three seconds, everything else that is held ticks faster.
    const holds = held.has(name) && e.t - cast.end <= (e.kind === 'remove' ? 60 : 3.2)
    if (holds && (hit || e.kind === 'remove')) {
      cast.end = Math.max(cast.end, e.t)
      if (cast.end - cast.start > 0.3) cast.status = 'channel'
    }
    if (e.kind === 'remove') continue
    if (!holds && (e.periodic || e.kind === 'absorb')) {
      // Ticks and shields work on long after the cast that put them on this unit.
      let i = row.at
      while (i >= 0 && list[i].dst !== e.dst && !list[i].targets?.includes(e.dst)) i--
      cast = i >= 0 && e.t - list[i].end <= 60 ? list[i] : undefined
    } else if (!holds && !(e.kind === 'damage' && e.t <= (worn.get(cast) ?? -1) + 0.1)) {
      const wait = laid.has(name) ? 60 : e.kind === 'damage' ? 2.5 : 0.65
      if (e.t - cast.end > wait) cast = undefined
    }
    if (!cast) continue
    if (e.dst) reach(cast, e.dst)
    if (e.kind === 'debuff' && e.dst !== e.src && !cursed.has(cast)) cursed.set(cast, e.dst)
    if (!hit) continue
    source.set(e, cast)
    cast.effects.push(e)
  }
  for (const { spans } of units.values())
    for (const s of spans) {
      weigh(s, aimed.has(s))
      aim(s, cursed.get(s))
    }
  for (const e of f.events) {
    if (e.kind !== 'death' || !e.dst.startsWith('Player-')) continue
    const cast = source.get(deathPacket(f, e, 1.5).last!)
    if (cast) (cast.kills ??= []).push(e.dst)
  }
  return { units: new Map([...units].map(([id, unit]) => [id, unit.spans])), source, told }
}
/** Life drained from an enemy also heals its caster, and a wave of light also burns enemies. The
 * two never add up: what counts is whom the cast was aimed at, or whether it healed others. */
function weigh(cast: CastSpan, hostile: boolean) {
  const { effects } = cast
  // An instant kill has no amount.
  if (effects.every((e) => e.extra === '即死')) return
  const harms = effects.some((e) => e.kind === 'damage')
  const mends =
    !(harms && hostile) && effects.some((e) => e.kind !== 'damage' && (!harms || e.dst !== cast.src))
  if (mends) cast.mends = true
  const own = (e: LogEvent) => e.kind === 'damage' && e.dst === cast.src
  if (!mends && effects.every((e) => e.kind !== 'damage' || own(e))) cast.self = true
  cast.amount = 0
  for (const e of effects) {
    if (own(e) && !cast.self) cast.hurt = (cast.hurt ?? 0) + (e.amount ?? 0)
    if ((e.kind === 'damage') === mends || (own(e) && !cast.self)) continue
    cast.amount += e.amount ?? 0
    if (e.excess) cast.excess = (cast.excess ?? 0) + e.excess
    if (e.crit && !e.periodic) cast.crit = true
  }
}
function reach(cast: CastSpan, dst: string) {
  cast.targets ??= cast.dst ? [cast.dst] : []
  if (!cast.targets.includes(dst)) cast.targets.push(dst)
}
/** Names the unit that was hit. The log of a spell without a target names nobody, and an aura that
 * the caster gets from it stands before its first hit. */
function aim(cast: CastSpan, cursed?: string) {
  const { src, effects, mends, targets } = cast
  if (!targets) return
  const hit = effects.find((e) => (e.kind === 'damage') === !mends && (mends || e.dst !== src))?.dst
  const blow = mends ? undefined : hit ?? cursed
  if (!cast.dst || (blow && cast.dst === src)) cast.dst = blow ?? hit ?? targets[0]
  // What also falls on the caster is no target of it, unless he healed himself along with others.
  const counts = cast.dst === src || (mends && effects.some((e) => e.kind !== 'damage' && e.dst === src))
  cast.targets = [cast.dst, ...targets.filter((id) => id !== cast.dst && (id !== src || counts))]
}

/** Deaths of one unit and the times until it lived again. */
export function deadTimes(f: Fight, id: string, timeline = deathTimeline(f)) {
  const downs = timeline.get(id) ?? []
  const dead: [number, number][] = []
  for (const { t, back } of downs) {
    const from = Math.max(t, dead.at(-1)?.[1] ?? 0), to = Math.min(back, f.duration)
    if (to > from) dead.push([from, to])
  }
  return { deaths: downs.map((d) => d.t), dead }
}

export type CastTimeline = {
  /** One member, or every enemy of one name. */
  units: string[]
  /** Casts and mana gains in the order they began. */
  spans: CastSpan[]
  deaths: number[]
  dead: [number, number][]
  /** False if the log has no cast start of anybody on this side: nobody knows how long a cast took. */
  timed: boolean
  /** Whether the log would name a cancelled cast. */
  cancels: boolean
}

export function castTimeline(f: Fight, who: string | string[], casts = fightCasts(f)): CastTimeline {
  const units = [who].flat()
  const spans = units.flatMap((id) => casts.units.get(id) ?? [])
  const team = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const member = team.has(units[0])
  let next = -1
  // A rune's self-damage and its mana gain share an ID and a timestamp but must never be added up.
  for (const m of member ? manaEvents(f, units[0]) : [])
    spans.push({
      id: next--,
      src: m.src,
      dst: units[0],
      spell: m.spell,
      spellId: m.spellId,
      start: m.t,
      end: m.t,
      status: 'mana',
      amount: m.amount,
      ...(m.periodic && { periodic: true }),
      ...(m.waste ? { excess: m.waste } : {}),
      effects: [],
    })
  spans.sort((a, b) => a.start - b.start || a.end - b.end || Math.abs(a.id) - Math.abs(b.id))
  const timed = f.events.some((e) => e.kind === 'start' && team.has(e.src) === member)
  return {
    units,
    spans,
    ...(units.length > 1 ? { deaths: [], dead: [] } : deadTimes(f, units[0])),
    timed,
    cancels: timed && casts.told.has(units[0]),
  }
}

export type CastFigures = {
  done: number
  failed: number
  interrupted: number
  cut: number
  damage: number
  heal: number
  overheal: number
  /** What the member's shields took in this time, whenever they were cast. */
  shield: number
  gains: number
  mana: number
  waste: number
  /** The longest time alive between the end of one cast and the start of the next. */
  pause: number
}

/** A cast belongs to the part of the fight it took effect or stopped in, wherever its bar began. */
export const within = (s: CastSpan, from: number, to: number) => landing(s) >= from && landing(s) <= to

/** What one unit did in a part of the fight. Healing and damage are the same sums as in the tables. */
export function castFigures(f: Fight, line: CastTimeline, from: number, to: number): CastFigures {
  const sum: CastFigures = {
    done: 0, failed: 0, interrupted: 0, cut: 0, damage: 0, heal: 0, overheal: 0, shield: 0,
    gains: 0, mana: 0, waste: 0, pause: 0,
  }
  const busy: [number, number][] = line.dead.map(([a, b]) => [a, b])
  for (const s of line.spans) {
    // A bar that reaches in from outside is still no pause.
    if (isCast(s) && s.end >= from && s.start <= to) busy.push([s.start, s.end])
    if (!within(s, from, to)) continue
    if (s.status === 'mana') {
      sum.gains++
      sum.mana += s.amount ?? 0
      sum.waste += s.excess ?? 0
    } else if (isCast(s)) {
      if (landed(s)) sum.done++
      else sum[s.status as 'failed' | 'interrupted' | 'cut']++
    }
  }
  busy.push([to, to])
  let end = from
  for (const [a, b] of busy.sort((x, y) => x[0] - y[0])) {
    sum.pause = Math.max(sum.pause, Math.min(a, to) - end)
    end = Math.max(end, b)
  }
  const [first] = line.units
  const units = new Map(f.actors.map((a) => [a.id, a]))
  // A member is credited with the work of pets. An enemy has no such credit.
  const member = units.get(first)?.kind === 'player'
  const mine = (e: LogEvent, credit?: string) =>
    member ? credit === first : line.units.includes(e.src)
  for (const e of f.events) {
    if (e.t < from) continue
    if (e.t > to) break
    if (e.kind === 'damage' && mine(e, e.damage)) sum.damage += e.amount ?? 0
    else if (e.kind === 'heal' && mine(e, e.heal)) {
      sum.heal += e.amount ?? 0
      sum.overheal += e.excess ?? 0
    } else if (member && shielder(units, e) === first) sum.shield += e.amount ?? 0
  }
  return sum
}
