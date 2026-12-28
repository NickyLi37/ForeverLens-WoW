import type { Actor, Fight, ManaGain, Sample } from './model.ts'
import type { ManaMember } from './mana.ts'
import { deathTimeline, type Down } from './scene.ts'
import { isManaItem } from './supplyCatalog.ts'

export type ManaPoint = {
  t: number
  power: number
  cap: number
  /** The line begins anew here. */
  start: boolean
  /** Only the time since the sample before is too long. The two can still be compared. */
  gap?: true
}
/** A stretch of the fight without a reading. `rise`: how much more mana there was after it. */
export type ManaBreak = { from: number; to: number; rise: number }
/** One icon on the time axis, `x` its middle. Gains too close for icons of their own share it. */
export type ManaMark = { x: number; gains: ManaGain[] }

/** Samples further apart than these seconds do not say what the bar did in between. */
export const longest = 4

export const manaShare = (s: ManaPoint) => ((100 * s.power) / s.cap).toFixed(1) + '%'

export function isManaSample(s: Sample) {
  return s.resource === 0 && s.hp > 0 && s.cap != null && Number.isFinite(s.cap) && s.cap > 0 &&
    s.power != null && s.power >= 0 && s.power <= s.cap
}

/** The recorded mana only. Never drawn across another resource, a death, a new maximum or a gap
 * in the advanced log. */
export function manaSeries(f: Fight, actor: Actor, deaths = deathTimeline(f).get(actor.id) ?? []) {
  const points: ManaPoint[] = []
  const breaks: ManaBreak[] = []
  let dead = 0, back = 0, start = true, fell = false, low: ManaPoint | undefined
  for (const s of actor.samples) {
    // A reading at the instant of the killing blow still belongs to the life before it.
    while (dead < deaths.length && deaths[dead].t < s.t) {
      fell = start = true
      back = Math.max(back, deaths[dead++].back)
    }
    if (!isManaSample(s) || !(s.t >= 0 && s.t <= f.duration) || s.t < back) {
      start = true
      continue
    }
    const prev = points.at(-1)
    const other = start || !prev || prev.cap !== s.cap
    const gap = !!prev && s.t - prev.t > longest
    const point: ManaPoint = { t: s.t, cap: s.cap!, power: s.power!, start: other || gap }
    if (gap && !other) point.gap = true
    if (gap && !fell) breaks.push({ from: prev.t, to: s.t, rise: other ? 0 : Math.max(0, point.power - prev.power) })
    if (!low || point.power / point.cap < low.power / low.cap) low = point
    points.push(point)
    start = fell = false
  }
  return { points, breaks, low }
}
export type ManaSeries = ReturnType<typeof manaSeries>

/** Seconds on his feet. */
export function secondsAlive(f: Fight, deaths: Down[]) {
  let up = f.duration, until = 0
  for (const { t, back } of deaths) {
    const from = Math.max(t, until), to = Math.min(back, f.duration)
    if (to <= from) continue
    up -= to - from
    until = to
  }
  return up
}

export function nearestMana(points: ManaPoint[], time: number) {
  let a = 0, b = points.length
  while (a < b) {
    const mid = (a + b) >>> 1
    if (points[mid].t < time) a = mid + 1
    else b = mid
  }
  return a && (a === points.length || time - points[a-1].t <= points[a].t - time)
    ? points[a-1] : points[a]
}

const inTime = (a: ManaGain, b: ManaGain) => a.t - b.t
// A step smaller than this share of the bar cannot be made out on the curve.
const visible = 0.03
/** The gains with an icon on the time axis: whatever was used by hand or moves the bar visibly.
 * A chosen source shows every one of its gains. */
export function manaUses(row: ManaMember, cap: number, spell = 0, all = false) {
  return row.sources
    .filter((s) => !spell || s.id === spell)
    .flatMap((s) => s.events.filter((e) =>
      all || spell || isManaItem(s.id) || e.amount + e.waste >= visible * cap))
    .sort(inTime)
}
export const manaOverflows = (row: ManaMember, spell = 0) =>
  row.sources
    .filter((s) => !spell || s.id === spell)
    .flatMap((s) => s.events.filter((e) => e.waste > 0))
    .sort(inTime)

/** Icons `size` wide that never touch. One in the way of the last moves aside by up to `slack`,
 * further than that it shares its place. `more` is the room for the count beside a shared icon. */
export function markAxis(gains: ManaGain[], x: (t: number) => number, size = 24, slack = 6, more = 14) {
  const marks: ManaMark[] = []
  let end = -Infinity
  for (const gain of gains) {
    const left = x(gain.t) - size / 2
    const last = marks.at(-1)
    if (last && end - left > slack) {
      if (last.gains.length === 1) end += more
      last.gains.push(gain)
      continue
    }
    const start = Math.max(left, end)
    marks.push({ x: start + size / 2, gains: [gain] })
    end = start + size
  }
  return marks
}
