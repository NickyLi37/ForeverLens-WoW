import type { Actor, Sample } from './model.ts'
import type { Mechanic } from './guidebook.ts'

/** A position in log coordinates, which are yards. */
export type Spot = { x: number; y: number }
/** A ruler end or a ring centre: it follows a unit, or stays where it was put. */
export type Anchor = { id: string } | Spot
/** `slot` is the number and colour an object keeps for as long as it exists. */
export type Ruler = { slot: number; a: Anchor; b: Anchor }
/** `label` is the guide card a ring was sized from, in Chinese and in English. */
export type Ring = { slot: number; at: Anchor; radius: number; label?: Mechanic['name'] }
/** A unit on the map at one moment, at its recorded position. */
export type Unit = { a: Actor; s: Sample; dead: boolean; stale: boolean }

export const limit = 4
export const presets = [5, 8, 10, 15, 20, 30, 40]
export const tints = ['#7fdcff', '#ffd27a', '#d6b4ff', '#8fe6a9']

export const follows = (p: Anchor): p is { id: string } => 'id' in p
export const yards = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
/** The same unit, or two spots on the ground at most `near` yards apart. */
export const same = (a: Anchor, b: Anchor, near = 0) =>
  follows(a) ? follows(b) && a.id === b.id : !follows(b) && yards(a, b) <= near
/** Custom radii stay within 1 to 100 yards, in half-yard steps. */
export const tidy = (yd: number) =>
  Number.isFinite(yd) ? Math.min(100, Math.max(1, Math.round(yd * 2) / 2)) : 10
export const yd = (n: number, en: boolean) =>
  (Number.isInteger(n) ? String(n) : n.toFixed(1)) + (en ? ' yd' : ' 码')

/** Where an anchor is now. A followed unit that is not on the map gives nothing. */
export function locate(p: Anchor, units: Unit[]): { spot: Spot; unit?: Unit } | undefined {
  if (!follows(p)) return { spot: p }
  const unit = units.find((u) => u.a.id === p.id)
  return unit && { spot: unit.s, unit }
}

export type Span = { a: Spot; b: Spot; yards: number; faded: boolean }
/** A ruler's ends and length. `faded` marks an end whose last position is old. */
export function span(r: Ruler, units: Unit[]): Span | undefined {
  const a = locate(r.a, units),
    b = locate(r.b, units)
  if (!a || !b) return
  return {
    a: a.spot,
    b: b.spot,
    yards: yards(a.spot, b.spot),
    faded: !!(a.unit?.stale || b.unit?.stale),
  }
}

export type Reach = {
  at: Spot
  unit?: Unit
  inside: Unit[]
  players: number
  enemies: number
  faded: boolean
}
/**
 * Who stands inside a ring. The unit it follows, the dead and anyone without a recent
 * position are left out, and so is every unit the replay is not showing.
 */
export function reach(ring: Ring, units: Unit[]): Reach | undefined {
  const centre = locate(ring.at, units)
  if (!centre) return
  const inside = units.filter(
    (u) => u !== centre.unit && !u.dead && !u.stale && yards(u.s, centre.spot) <= ring.radius,
  )
  const players = inside.filter((u) => u.a.kind === 'player').length
  return {
    at: centre.spot,
    unit: centre.unit,
    inside,
    players,
    enemies: inside.length - players,
    faded: !!centre.unit?.stale,
  }
}
/** "圈内 3 人 · 敌方 1" / "3 inside · 1 foe": players first, then bosses and adds. */
export function reachText(got: Reach, en: boolean) {
  const foes = got.enemies
  return en
    ? got.players + ' inside' + (foes ? ' · ' + foes + (foes === 1 ? ' foe' : ' foes') : '')
    : '圈内 ' + got.players + ' 人' + (foes ? ' · 敌方 ' + foes : '')
}

/** Puts an object in the lowest free slot. At the limit the oldest one makes room. */
export function place<T extends { slot: number }>(list: T[], item: Omit<T, 'slot'>): T[] {
  const kept = list.length >= limit ? list.slice(list.length - limit + 1) : list
  let slot = 0
  while (kept.some((o) => o.slot === slot)) slot++
  return [...kept, { ...item, slot } as T]
}
/**
 * Clicking the unit or spot that already carries a ring of this radius takes the ring away.
 * A click lands within `near` yards of a pinned spot rather than on it exactly.
 */
export function toggleRing(list: Ring[], ring: Omit<Ring, 'slot'>, near = 0): Ring[] {
  const rest = list.filter((o) => !(o.radius === ring.radius && same(o.at, ring.at, near)))
  return rest.length < list.length ? rest : place(list, ring)
}

/** Yard ranges a guide text mentions: "10 码", "8 到 10 码", "15-yard cone", "20 yd". */
export function ranges(text: string): number[] {
  const found: number[] = []
  const unit =
    /(?:(\d+(?:\.\d+)?)\s*(?:-|–|~|到|至|to)\s*)?(\d+(?:\.\d+)?)\s*-?\s*(?:码|yards?\b|yds?\b)/gi
  for (const m of text.matchAll(unit))
    for (const raw of [m[1], m[2]]) {
      const n = Number(raw)
      if (raw && n >= 1 && n <= 100 && !found.includes(n)) found.push(n)
    }
  return found
}
/** A card's name in the language on screen, Chinese when it has no English one. */
export const cardName = (name: Mechanic['name'] | undefined, en: boolean) =>
  name ? name[+en] || name[0] : ''
export type GuideRange = { card: Mechanic['name']; radius: number }
/**
 * One quick pick for each card and range, in card order. Both languages are read,
 * so a range named in only one of them is still offered.
 */
export function guideRanges(cards: Mechanic[] | undefined, max = 8): GuideRange[] {
  const picks: GuideRange[] = []
  for (const card of cards || [])
    for (const radius of ranges([...card.what, ...card.how].join(' ')))
      if (picks.length < max) picks.push({ card: card.name, radius })
  return picks
}
