import { abilityName } from './abilityNames.ts'
import { effectName } from './manaEvidence.ts'
import { isManaItem } from './supplyCatalog.ts'
import { isCast, landed, landing, within, type CastSpan } from './castTimeline.ts'
import { guideFor } from './guidebook.ts'
import type { PatientCare } from './healingGaps.ts'
import type { Fight, LogEvent } from './model.ts'
import { steps } from './scale.ts'

/** A part of the fight and the pixels it is drawn on. */
export type View = { from: number; to: number; width: number }
export const xOf = (v: View, t: number) => ((t - v.from) * v.width) / (v.to - v.from)

/** Whole seconds, because that is what the page prints, and at least five of them. */
export function fit(a: number, b: number, duration: number): [number, number] {
  const span = Math.min(duration, Math.max(5, b - a))
  const from = Math.round(Math.max(0, Math.min(duration - span, a)))
  const to = Math.round(from + span)
  return [from, to > duration - 0.5 ? duration : to]
}
/** A fight that short is shown whole. */
export const SHORT = 40
/** Thirty seconds around a moment, from a round second. */
export function around(t: number, duration: number): [number, number] {
  if (duration <= SHORT) return [0, duration]
  const from = Math.min(Math.max(0, Math.floor((t - 15) / 5) * 5), Math.floor(duration - 30))
  return fit(from, from + 30, duration)
}

/** Times at least eighty pixels apart, counted from the left edge. */
export function gridLines(v: View) {
  const span = v.to - v.from
  const fine = (s: number) => (s * v.width) / span >= 80 && (s !== 3 || span % 5 > 0)
  const step = steps.find(fine) ?? 1200
  const lines: number[] = []
  for (let t = v.from + step; t < v.to - step / 2; t += step) lines.push(t)
  return lines
}

/** What a mark stands for. The styles give each look its colour. */
export type Look =
  | 'cast'
  | 'over'
  | 'mana'
  | 'auto'
  | 'lost'
  | 'kick'
  | 'bar'
  | 'spell'
  | 'fatal'
  | 'filler'
  | 'given'
  | 'other'
  | 'fall'
  | 'fallen'
  | 'hit'
export type Mark = {
  id: number
  start: number
  end: number
  /** When it took effect. */
  at: number
  look: Look
  /** Picture of the class it went to. */
  icon?: string
  /** A bar whose landing killed somebody. */
  fatal?: boolean
  span?: CastSpan
  /** The use of a potion, which stands under the mark of its mana. */
  also?: number
  event?: LogEvent
}
export const markOf = (span: CastSpan, look: Look, icon?: string): Mark => ({
  id: span.id,
  start: span.start,
  end: span.end,
  at: landing(span),
  look,
  icon,
  span,
})
export const shown = (m: Mark, v: View) => m.end >= v.from && m.start <= v.to
export const isPicked = (m: Mark, id?: number) => id != null && (m.id === id || m.also === id)

/** A bar, with its corners rounded by `r`. */
export function box(x: number, y: number, w: number, h: number, r = 0) {
  if (!r) return `M${x} ${y}h${w}v${h}h${-w}z`
  const turn = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`
  const across = w - 2 * r,
    down = h - 2 * r
  return (
    `M${x + r} ${y}h${across}${turn(r, r)}v${down}${turn(-r, r)}` +
    `h${-across}${turn(-r, -r)}v${-down}${turn(r, -r)}z`
  )
}
export const diamond = (x: number, y: number, r: number) =>
  `M${+(x - r).toFixed(1)} ${y}l${r} ${-r}l${r} ${r}l${-r} ${r}z`

// The global cooldown keeps two casts about a second and a half apart. Where that is only a few
// pixels the marks get thinner, so that a run of casts stays a row of lines and never a block.
export function thickness(v: View) {
  const room = (1.5 * v.width) / (v.to - v.from)
  return room >= 4.5 ? 3 : room >= 3 ? 2 : 1
}
const ICON = 14
type Drawn = {
  mark: Mark
  left: number
  right: number
  /** Room for the picture of the target inside a long bar. */
  slot?: number
}
/**
 * The marks of a lane, which come in the order of their time: one path for each look, so that a
 * long fight stays a handful of elements, and the pictures of the targets that have room.
 * `thin` is for all spells in one strip, `taken` for the middle of anything else in the lane.
 */
export function drawLane(marks: Mark[], v: View, thin = false, taken: number[] = []) {
  const thick = thin ? 1 : thickness(v)
  const paths = new Map<string, string>()
  const add = (key: string, d: string) => paths.set(key, (paths.get(key) ?? '') + d)
  const drawn: Drawn[] = []
  const inside = (x: number, size: number) =>
    Math.max(0, Math.min(Math.round(v.width) - size, Math.round(x)))
  // One pixel stays free between two marks.
  let free = -Infinity
  for (const mark of marks) {
    if (!shown(mark, v)) continue
    const { look } = mark
    const at = xOf(v, mark.at)
    if (look === 'spell' || look === 'fatal') {
      add(look, diamond(at, 13, 6.4))
      drawn.push({ mark, left: at - 7, right: at + 7 })
      continue
    }
    // A bar that goes on beyond the open part ends at its edge.
    const begin = inside(xOf(v, mark.start), thick),
      end = inside(xOf(v, mark.end), 0),
      open = Math.max(begin, free)
    if (look === 'bar' || look === 'kick' || look === 'lost') {
      const right = Math.max(begin + thick, end - 1)
      if (right <= open) continue
      if (look === 'lost') add(look, box(open + 0.5, 6.5, right - open - 1, 13))
      else add(look, box(open, 6, right - open, 14, right - open < 6 ? 0 : 2))
      if (mark.fatal) add('fatal', diamond(xOf(v, mark.end), 13, 5.4))
      drawn.push({ mark, left: open, right: mark.fatal ? end + 6 : right })
      free = right + 1
      continue
    }
    const fine = look === 'auto' || look === 'filler' || look === 'fall' || look === 'fallen'
    let size = fine ? Math.min(2, thick) : thick
    if (thin && look === 'mana') size = 2
    else if (look === 'given' && thick === 3) size = 4
    const x = Math.max(inside(at - size / 2, size), free)
    // Pushed too far from its time it would lie. The line before it stands for both.
    if (x - at > thick + 1) continue
    const trail = !fine && thick > 1 && end - open >= 2
    if (trail) add(look + ' is-trail', box(open, 6, end - open, 14))
    if (at < 0 || at > v.width) {
      if (trail) drawn.push({ mark, left: open, right: end })
      continue
    }
    if (look === 'over' || look === 'other') add(look, box(x + 0.5, 6.5, size - 1, 13))
    else if (look === 'auto' || look === 'filler') add(look, box(x, 9, size, 8))
    else add(look, box(x, 6, size, 14))
    // A cast lands at the end of its bar, a channel at the beginning.
    const room = ICON + 6
    let slot: number | undefined
    if (trail && x - open >= room) slot = open + 3
    else if (trail && end - x - size >= room) slot = x + size + 3
    const right = Math.max(x + size, trail ? end : 0)
    drawn.push({ mark, left: trail ? open : x, right, slot })
    free = right + 1
  }
  return { paths: [...paths], drawn, icons: targets(drawn, v.width, taken) }
}

/** The class a cast went to: inside a long bar, else behind the mark. With no room for most of
 * them a lane shows none, because a few would look as if they meant something. */
function targets(drawn: Drawn[], width: number, taken: number[]) {
  const list = drawn.flatMap(({ mark, right, slot }, i) => {
    if (!mark.icon) return []
    const x = slot ?? Math.round(right) + 4
    const next = Math.min(width + 4, drawn[i + 1]?.left ?? Infinity)
    const free = !taken.some((m) => x < m + ICON / 2 && m - ICON / 2 < x + ICON)
    return [{ x, src: mark.icon, fits: free && (slot != null || x + ICON + 2 <= next) }]
  })
  const icons = list.filter((i) => i.fits)
  return icons.length >= 0.75 * list.length ? icons : []
}

/** One lane for each spell. The ranks of a spell, or a potion and its mana, are one to the player. */
export type SpellLane = {
  key: string
  first: CastSpan
  spans: CastSpan[]
  marks: Mark[]
  /** What the lanes are opened for, or what goes on by itself all the time. */
  tone?: 'main' | 'quiet'
}
export const spellName = (s: CastSpan) =>
  s.spellId && (s.status === 'mana' || isManaItem(s.spellId)) ? effectName(s.spellId, s.spell) : abilityName(s.spell, s.spellId)
function bySpell(spans: CastSpan[]) {
  const lanes = new Map<string, SpellLane>()
  for (const s of spans) {
    const key = spellName(s)
    const lane = lanes.get(key)
    if (lane) lane.spans.push(s)
    else lanes.set(key, { key, first: s, spans: [s], marks: [] })
  }
  return [...lanes.values()]
}
const rank = (l: SpellLane) => (l.tone === 'main' ? 0 : l.tone === 'quiet' ? 2 : 1)
const inOrder = (lanes: SpellLane[]) =>
  lanes.sort((a, b) => rank(a) - rank(b) || b.spans.length - a.spans.length)
/** Gives the picture that stands behind the mark of a cast. */
type Aim = (s: CastSpan) => string | undefined

function memberLook(s: CastSpan): Look {
  if (s.status === 'mana' || s.status === 'auto') return s.status
  if (s.status === 'interrupted') return 'kick'
  if (s.status === 'failed' || s.status === 'cut') return 'lost'
  return s.mends && !s.amount && s.excess ? 'over' : 'cast'
}
/** A member's spells, the most used first, then whatever gives mana, then the auto shots. */
export function memberLanes(spans: CastSpan[], aim?: Aim) {
  const lanes = bySpell(spans)
  for (const lane of lanes) {
    const gains = lane.spans.filter((s) => s.status === 'mana')
    const together = (a: CastSpan, b: CastSpan) => !b.periodic && Math.abs(a.end - b.end) < 0.5
    if (lane.first.status === 'auto') lane.tone = 'quiet'
    else if (!gains.length) lane.tone = 'main'
    for (const s of lane.spans) {
      // The mana of a potion comes with its use. One mark stands for both.
      if (isCast(s) && gains.some((g) => together(s, g))) continue
      const use = s.status === 'mana' && lane.spans.find((c) => isCast(c) && together(c, s))
      const mark = markOf(s, memberLook(s), landed(s) ? aim?.(s) : undefined)
      lane.marks.push(use ? { ...mark, also: use.id } : mark)
    }
  }
  return inOrder(lanes)
}
/** The spells of an enemy: those of the guide first, and what it does every few seconds last. */
export function foeLanes(f: Fight, spans: CastSpan[], aim?: Aim) {
  const guide = new Set(guideFor(f.encounter)?.mechanics?.flatMap((m) => m.ids ?? []))
  const lanes = bySpell(spans.filter((s) => s.status !== 'auto'))
  for (const lane of lanes) {
    const filler = (gap: number) =>
      lane.spans.length > Math.max(5, f.duration / gap) && lane.spans.every((s) => s.status === 'instant')
    // A card can explain the normal shot of a boss too. That one comes every second or two.
    if (lane.spans.some((s) => guide.has(s.spellId ?? 0)) && !filler(2.5)) lane.tone = 'main'
    else if (filler(5)) lane.tone = 'quiet'
    for (const s of lane.spans) {
      const plain = lane.tone === 'quiet' ? 'filler' : 'spell'
      const look: Look =
        s.status === 'interrupted'
          ? 'kick'
          : !landed(s)
            ? 'lost'
            : s.end - s.start >= 0.05
              ? 'bar'
              : s.kills
                ? 'fatal'
                : plain
      const mark = markOf(s, look, aim?.(s))
      lane.marks.push(look === 'bar' && s.kills ? { ...mark, fatal: true } : mark)
    }
  }
  return inOrder(lanes)
}
/** Those with a mark on the open part, each with the number of its records there. */
export const openLanes = (lanes: SpellLane[], v: View) =>
  lanes
    .filter((lane) => lane.marks.some((m) => shown(m, v)))
    .map((lane) => ({ lane, count: lane.spans.filter((s) => within(s, v.from, v.to)).length }))

/** Heights of the health of a member and of the hits below it. */
export const HEALTH = 64
export const HITS = 22
export const heightOf = (pct: number) => 4 + (HEALTH - 8) * (1 - pct / 100)
/** Health goes in steps from reading to reading, falls to zero at a death and starts anew after it. */
export function healthPath({ health, dead }: Pick<PatientCare, 'health' | 'dead'>, v: View) {
  const isDead = (t: number) => dead.some(([a, b]) => a <= t && t < b)
  const points = [
    ...health.filter((s) => !isDead(s.t)),
    ...dead.map(([t]) => ({ t, pct: 0 })),
  ].sort((a, b) => a.t - b.t)
  let d = ''
  let last: number | undefined
  for (const { t, pct } of points) {
    if (t > v.to) break
    const fell = isDead(t)
    if (t >= v.from) {
      const y = heightOf(pct).toFixed(1)
      const x = xOf(v, t).toFixed(1)
      if (!d && last != null) d = 'M0 ' + heightOf(last).toFixed(1)
      if (last != null) d += 'H' + x + 'V' + y
      else if (!fell) d += 'M' + x + ' ' + y
    }
    last = fell ? undefined : pct
  }
  if (last == null) return d
  return (d || 'M0 ' + heightOf(last).toFixed(1)) + 'H' + v.width
}
/** A bar for each hit, no thicker than leaves a gap to the next. Of hits on one spot the hardest
 * shows. */
export function hitBars(hits: LogEvent[], v: View) {
  const size = [0, 1, 2, 4][thickness(v)]
  const seen = hits.filter((e) => e.t >= v.from && e.t <= v.to)
  const hardest = seen.reduce<LogEvent | undefined>(
    (a, b) => (a && (a.amount ?? 0) >= (b.amount ?? 0) ? a : b),
    undefined,
  )
  const most = Math.max(1, hardest?.amount ?? 0)
  const bars = new Map<number, number>()
  for (const e of seen) {
    const x = Math.round((xOf(v, e.t) - size / 2) / (size + 1)) * (size + 1)
    bars.set(x, Math.max(bars.get(x) ?? 0, 3, Math.round(((e.amount ?? 0) / most) * (HITS - 4))))
  }
  return { size, bars: [...bars], hardest }
}
/** The side of a hit on which so many pixels of words cover no other hit. */
export function besideHit(hit: LogEvent, wide: number, bars: [number, number][], v: View) {
  const x = xOf(v, hit.t)
  const free = (from: number, to: number) =>
    from >= 0 && to <= v.width && !bars.some(([at]) => at > from - 5 && at < to)
  return free(x - 8 - wide, x - 5) ? 'left' : free(x + 5, x + 8 + wide) ? 'right' : undefined
}
