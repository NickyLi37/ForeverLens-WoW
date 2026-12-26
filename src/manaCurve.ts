import type { Actor, Fight, ManaGain, Sample } from './model.ts'
import type { ManaMember } from './mana.ts'
import { supplyInfo } from './supplyCatalog.ts'

export type ManaPoint = { t: number; power: number; cap: number; start: boolean }
export type ManaMarker = { t: number; sample?: ManaPoint; gain?: ManaGain; low?: boolean }

export function isManaSample(s: Sample) {
  return s.resource === 0 && s.hp > 0 && s.cap != null && Number.isFinite(s.cap) && s.cap > 0 &&
    s.power != null && s.power >= 0 && s.power <= s.cap
}

/** The chart shows recorded mana only. Don't interpolate across another
 * resource, a death, a cap change or a gap in the advanced log. */
export function manaSeries(f: Fight, actor: Actor) {
  const points: ManaPoint[] = []
  const deaths = f.events.filter(e => e.kind === 'death' && e.dst === actor.id)
  let dead = 0, start = true, low: ManaPoint | undefined
  for (const s of actor.samples) {
    if (!isManaSample(s) || !(s.t >= 0 && s.t <= f.duration)) {
      start = true
      continue
    }
    while (dead < deaths.length && deaths[dead].t <= s.t) {
      start = true
      dead++
    }
    const prev = points.at(-1)
    const point = {
      t: s.t, cap: s.cap!, power: s.power!,
      start: start || !prev || prev.cap !== s.cap || s.t - prev.t > 4,
    }
    if (!low || point.power / point.cap < low.power / low.cap) low = point
    points.push(point)
    start = false
  }
  return { points, low }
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

/** Keep the log timestamp even when the nearest sample is a different tick.
 * A gain with no matching sample belongs on the time axis only. */
export function manaMarkers(series: ReturnType<typeof manaSeries>, row: ManaMember, spell: number, overflow: boolean) {
  const { points, low } = series
  const markers: ManaMarker[] = low ? [{ t: low.t, sample: low, low: true }] : []
  for (const source of row.sources) {
    const consumable = ['mana', 'both', 'gem', 'rune'].includes(supplyInfo(source.id)?.[0] ?? '')
    for (const gain of source.events) {
      if (spell ? spell !== source.id : !consumable && !(overflow && gain.waste > 0)) continue
      const sample = nearestMana(points, gain.t)
      markers.push({ t: gain.t, gain, sample: !gain.afterSnap && sample?.t === gain.t ? sample : undefined })
    }
  }
  return markers.sort((a, b) => a.t - b.t)
}
