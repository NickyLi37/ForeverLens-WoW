import { holyPriest, spiritTime, type Actor, type Fight, type Sample } from './model.ts'
import { atOrBefore, color, fmt, glyph, metrics, statZero, type Roster } from './analysis.ts'
import { fieldBase, type FloorLayer } from './terrain.ts'
import { screenRect } from './maps.ts'
import { language, currentLocale, t as localized } from './locale.ts'
import {
  cardName,
  locate,
  reach,
  reachText,
  span,
  tints,
  yards,
  yd,
  type Anchor,
  type Ring,
  type Ruler,
} from './measure.ts'

const tau = Math.PI * 2
export const bossTint = (index: number) => ['#ff886b', '#ffe088', '#c7abff', '#77e2ff'][index % 4]
// Prefix sums keep the replay sidebar in sync at the exact timestamp even
// when seeking backward, without rescanning the entire encounter per frame.
export function replayTotals(f: Fight) {
  type Series = { t: number; amount: number }[]
  const book = new Map<string, Record<(typeof metrics)[number], Series>>()
  for (const e of f.events) {
    if (!e.amount) continue
    for (const metric of metrics) {
      const id = e[metric]
      if (!id) continue
      let series = book.get(id)
      if (!series) {
        series = { damage: [], taken: [], heal: [] }
        book.set(id, series)
      }
      const a = series[metric]
      a.push({ t: e.t, amount: (a.at(-1)?.amount || 0) + e.amount })
    }
  }
  return (lo: number, hi: number) => {
    const rows = new Map<string, ReturnType<typeof statZero>>(),
      total = statZero()
    for (const [id, series] of book) {
      const row = statZero()
      for (const m of metrics) {
        const a = series[m],
          tail = atOrBefore(a, hi)
        let start = atOrBefore(a, lo)
        while (start >= 0 && a[start].t === lo) start--
        row[m] = (a[tail]?.amount || 0) - (a[start]?.amount || 0)
        total[m] += row[m]
      }
      if (row.damage || row.heal || row.taken) rows.set(id, row)
    }
    return { rows, total }
  }
}
export type Bounds = { x: number; y: number; w: number; h: number }
type Point = { x: number; y: number }
function box(points: Point[]): Bounds | null {
  let x1 = Infinity,
    x2 = -Infinity,
    y1 = Infinity,
    y2 = -Infinity
  for (const s of points) {
    x1 = Math.min(x1, -s.y)
    x2 = Math.max(x2, -s.y)
    y1 = Math.min(y1, -s.x)
    y2 = Math.max(y2, -s.x)
  }
  if (!points.length) return null
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: Math.max(24, x2 - x1), h: Math.max(23, y2 - y1) }
}
const visible = (f: Fight) =>
  f.actors.filter(
    (a) => a.kind === 'player' || a.kind === 'boss' || (f.result === 'pack' && a.kind === 'enemy'),
  )
export function frame(f: Fight) {
  return box(visible(f).flatMap((a) => a.samples))
}
export function available(f: Fight) {
  const samples = visible(f).flatMap((a) => a.samples)
  const byTime = samples.map((s) => s.t).sort((a, b) => a - b)
  return { count: samples.length, first: byTime[0], last: byTime[byTime.length - 1] }
}
function blend(a: Bounds, b: Bounds, p: number): Bounds {
  return {
    x: a.x + (b.x - a.x) * p,
    y: a.y + (b.y - a.y) * p,
    w: a.w + (b.w - a.w) * p,
    h: a.h + (b.h - a.h) * p,
  }
}
// Use local windows so a distant entrance or a release to the graveyard cannot
// compress an entire raid into one stack. The same time always gives the same camera.
export function makeCamera(f: Fight) {
  const units = visible(f)
  const full = frame(f)
  if (!full) return () => null
  const every = Math.max(2, f.duration / 1800)
  const frames: Bounds[] = []
  const points = units.flatMap((a) => a.samples).sort((a, b) => a.t - b.t)
  for (let i = 0; i <= Math.ceil(f.duration / every); i++) {
    const t = i * every
    let now = points.slice(atOrBefore(points, t - 6) + 1, atOrBefore(points, t + 6) + 1)
    if (now.length > 10) {
      const half = now.length >> 1
      const cx = now.map((p) => p.x).sort((a, b) => a - b)[half]
      const cy = now.map((p) => p.y).sort((a, b) => a - b)[half]
      const near = now.filter((p) => Math.hypot(cx - p.x, cy - p.y) < 90)
      if (near.length >= now.length * 0.7) now = near
    }
    const found = box(now)
    if (!found) {
      frames.push(frames.at(-1) ?? full)
      continue
    }
    frames.push({ ...found, w: Math.max(32, found.w + 4), h: Math.max(28, found.h + 4) })
  }
  const stable = frames.map((b, i) =>
    blend(b, blend(frames[i - 1] ?? b, frames[i + 1] ?? b, 0.5), 0.45),
  )
  return (time: number, actor?: Actor): Bounds => {
    const position = Math.max(0, Math.min(stable.length - 1, time / every)),
      i = Math.floor(position)
    const current = blend(stable[i], stable[i + 1] ?? stable[i], position - i)
    if (actor) {
      const at = atOrBefore(actor.samples, time)
      if (at >= 0) {
        const p = project(actor.samples[at], actor.samples[at + 1], time)
        return { x: -p.y, y: -p.x, w: Math.min(65, current.w), h: Math.min(42, current.h) }
      }
    }
    return current
  }
}
/** A death: the killing blow, and when the unit stood again. `Infinity` if it never did. */
export type Down = { t: number; back: number }
/** The deaths of every unit, for all pages alike.
 *
 * SPELL_RESURRECT records a cast, not the instant a player accepts it. Positive HP in a later
 * sample also handles self-resurrections without casts, so the cast only counts in a log without
 * samples. A priest acts on as a spirit with full health. That is no life: it ends with the second
 * mark of the log, or after its longest time where the log has none. */
export function deathTimeline(f: Fight) {
  const timeline = new Map<string, Down[]>()
  const units = new Map(f.actors.map((a) => [a.id, a]))
  const raised = f.events.filter((e) => e.kind === 'resurrect')
  for (const e of f.events) {
    if (e.kind !== 'death') continue
    const { samples = [], spec } = units.get(e.dst) ?? {}
    const cast = raised.find((x) => x.dst === e.dst && x.t > e.t)?.t ?? Infinity
    let back = cast
    if (samples.length) {
      const spirit = spec === holyPriest ? Math.min(e.t + spiritTime / 1000, cast) : e.t
      let i = atOrBefore(samples, Math.max(e.t, e.loggedAt ?? spirit)) + 1
      while (i < samples.length && samples[i].hp <= 0) i++
      back = samples[i]?.t ?? Infinity
    }
    const known = timeline.get(e.dst)
    if (known) known.push({ t: e.t, back })
    else timeline.set(e.dst, [{ t: e.t, back }])
  }
  return timeline
}
export const defeated = (timeline: ReturnType<typeof deathTimeline>, a: Actor, t: number) =>
  !!timeline.get(a.id)?.some((d) => d.t <= t && t < d.back)
export const worldSymbols = ['■', '▲', '◆', '✕', '★', '●', '☾', '☠']
const worldColors = [
  '#73b1ff',
  '#79ed64',
  '#e692ff',
  '#ff6b59',
  '#ffda58',
  '#ff9a40',
  '#e3f2ff',
  '#fffafa',
]
export function flags(f: Fight, t: number) {
  return f.markers?.filter((x) => x.t <= t && (x.end == null || t < x.end)) ?? []
}
type Marker = Point & {
  a: Actor
  s: Sample
  anchor: Point
  index: number
  radius: number
  dead: boolean
  stale: boolean
  /** Set by the spread check: another living player stands inside the chosen distance. */
  close?: boolean
  /** Set by a range ring that contains this unit: the ring's colour. */
  inside?: string
  /** Rendered name label bounding box, used for hit-testing stacked dots. */
  labelBox?: Box
}
type Box = [number, number, number, number]
const recentPlayer = (m: Pick<Marker, 'a' | 'dead' | 'stale'>) =>
  m.a.kind === 'player' && !m.dead && !m.stale

/** A recorded pair can be too close even with missing samples. Ruling out
 * every such pair requires a recent position for every living member. */
export function spreadReading(
  markers: Pick<Marker, 'a' | 'dead' | 'stale' | 'close'>[],
  team: Actor[],
  life: ReturnType<typeof deathTimeline>,
  t: number,
) {
  const recent = markers.filter(recentPlayer)
  if (recent.length < 2) return 'insufficient'
  const close = recent.filter((m) => m.close).length
  if (close) return close
  return recent.length === team.filter((a) => !defeated(life, a, t)).length ? 'clear' : 'partial'
}

/** Find the closest gap in successive rows of text, without moving the dot.
 * Only needed when every ordinary name placement is occupied. */
export function exactLabel(x: number, y: number, half: number, w: number, h: number, blocked: Box[]) {
  if (x < 0 || x > w || y < 0 || y > h || 2 * half + 4 > w) return
  const byLeft = [...blocked].sort((a, b) => a[0] - b[0])
  let best: Point | undefined
  let distance = Infinity
  for (let offset = 0; offset < h && offset < distance; offset += 18) {
    for (const row of offset ? [y - offset, y + offset] : [y]) {
      if (row < 10 || row > h - 10) continue
      let left = 2
      const gap = (right: number) => {
        if (right - left < 2 * half) return
        const cx = Math.max(left + half, Math.min(x, right - half))
        const d = Math.hypot(cx - x, offset)
        if (d < distance) {
          best = { x: cx, y: row }
          distance = d
        }
      }
      for (const [l, top, right, bottom] of byLeft) {
        if (row - 8 >= bottom || row + 8 <= top || right < left) continue
        gap(Math.min(w - 2, l - 1))
        left = Math.max(left, right + 1)
        if (left >= w) break
      }
      gap(w - 2)
    }
  }
  return best
}
/** Rulers and range rings laid over the map. Lengths come from recorded positions. */
export type Overlay = {
  tool: '' | 'measure' | 'ring'
  rulers: Ruler[]
  rings: Ring[]
  /** First end of the ruler being placed. */
  pending?: Anchor | null
  /** Pointer on the canvas and the unit under it, for the previews. */
  aim?: { x: number; y: number; id?: string } | null
  /** Radius the next ring gets. */
  radius: number
  /** Panels above the canvas, in canvas pixels. Labels keep clear of them. */
  avoid?: Box[]
}
type View = {
  t: number
  f: Fight
  roster: Roster
  badges: ReturnType<typeof makeBadgeLayout>
  trails: boolean
  names: boolean
  focus: string
  spawn?: { id: string; label: string }
  zoom: number
  pan: Point
  adds: boolean
  marksVisible: boolean
  /** Spread check in yards. Rings of half this radius touch when two players are too close. */
  spread?: number
  layer?: FloorLayer
  precision?: boolean
  art: (a: Actor) => HTMLImageElement | undefined
  theme: 'deep' | 'hyjal' | 'onyxia' | 'neutral'
  life: ReturnType<typeof deathTimeline>
  bounds: ReturnType<typeof frame>
  measure?: Overlay
}
export function project(point: Sample, next: Sample | undefined, t: number) {
  if (
    !next ||
    next.t <= point.t ||
    next.t - point.t > 4 ||
    Math.hypot(next.x - point.x, next.y - point.y) > 38
  )
    return point
  const u = Math.min(1, Math.max(0, (t - point.t) / (next.t - point.t)))
  const turn = Math.atan2(
    Math.sin(next.facing - point.facing),
    Math.cos(next.facing - point.facing),
  )
  return {
    ...point,
    facing: point.facing + turn * u,
    x: point.x + (next.x - point.x) * u,
    y: point.y + (next.y - point.y) * u,
  }
}
// All scene elements and the thumbnail locator use this same projection.
export function projection(w: number, h: number, bounds: Bounds | null, zoom: number, pan: Point) {
  const scale = bounds
    ? Math.max(
        0.01,
        Math.min(Math.max(120, w - 150) / bounds.w, Math.max(100, h - 158) / bounds.h),
      ) * zoom
    : 1
  const ox = w / 2 + pan.x,
    oy = h / 2 + 8 + pan.y
  const cx = (bounds?.x || 0) - pan.x / scale,
    cy = (bounds?.y || 0) - (pan.y + 8) / scale
  const viewport = { x: cx, y: cy, w: w / scale, h: h / scale }
  const pos = (p: Point) => ({ x: w / 2 + (-p.y - cx) * scale, y: h / 2 + (-p.x - cy) * scale })
  /** The map position under a canvas pixel: the inverse of `pos`. */
  const at = (p: Point) => ({ x: -((p.y - h / 2) / scale + cy), y: -((p.x - w / 2) / scale + cx) })
  return { scale, ox, oy, pos, at, viewport }
}
/** A followed spawn must disappear from both the map and the camera together. */
export function spawnStatus(sample: Sample | undefined, dead: boolean, t: number) {
  return dead ? 'dead' : !sample ? 'pending' : t - sample.t > 8 ? 'expired' : 'visible'
}
/** Who is on the map at `t`, at interpolated recorded positions. The replay draws exactly these. */
export function unitsAt(
  f: Fight,
  t: number,
  life: ReturnType<typeof deathTimeline>,
  adds: boolean,
) {
  const units: { a: Actor; s: Sample; index: number; dead: boolean; stale: boolean }[] = []
  for (const a of f.actors) {
    const small = a.kind === 'enemy'
    if (a.kind !== 'boss' && a.kind !== 'player' && !(small && adds)) continue
    const index = atOrBefore(a.samples, t)
    if (index < 0) continue
    const s = project(a.samples[index], a.samples[index + 1], t)
    const dead = defeated(life, a, t)
    if (small && spawnStatus(s, dead, t) !== 'visible') continue
    units.push({ a, s, index, dead, stale: t - s.t > 5 && !dead })
  }
  return units
}

type Badge = Pick<Marker, 'a' | 's' | 'anchor' | 'x' | 'y' | 'radius'>

/** One layout per replay camera. Only the badge can move, never its sampled position. */
export function makeBadgeLayout() {
  const previous = new Map<string, Badge>()
  let last = -Infinity
  let lastScale = 1
  return (markers: Badge[], t: number, scale: number) => {
    const elapsed = t - last
    const zoom = Math.abs(Math.log(scale / lastScale))
    last = t
    lastScale = scale
    // Seeking, changing scale abruptly or switching to dots starts a fresh layout.
    if (elapsed < 0 || elapsed > 1 || zoom > Math.LN2 || !markers.length) previous.clear()
    let settled = !zoom && previous.size === markers.length
    const decay = Math.exp(-6 * elapsed - 2 * zoom)
    const mobility = markers.map((m) => {
      const p = previous.get(m.a.id)
      if (!p) {
        settled = false
        return 8
      }
      // Transfer the screen offset, not the screen position. Panning and tracking
      // translate the group together without affecting the collision response.
      const yards = Math.hypot(m.s.x - p.s.x, m.s.y - p.s.y)
      const travel = scale * yards
      if (travel || p.radius !== m.radius) settled = false
      const dx = p.x - p.anchor.x
      const dy = p.y - p.anchor.y
      const distance = Math.hypot(dx, dy)
      if (travel >= 100 || yards > 38) return 8
      // A badge caught behind a group should not get dragged farther and farther
      // from its anchor. Above one icon width, pull harder and yield less.
      const stretch = Math.max(0, distance / 32 - 1)
      if (distance) {
        const crowded = markers.some(
          (b) =>
            b !== m &&
            (m.anchor.x - b.anchor.x) ** 2 + (m.anchor.y - b.anchor.y) ** 2 <
              (m.radius + b.radius + 6) ** 2,
        )
        // A stationary stack must stay still. Once clear, ease the badge back to its dot.
        if (!crowded && elapsed) settled = false
        const pull = travel * (1 + stretch) + (crowded ? 0 : 75 * elapsed)
        const keep =
          !crowded && elapsed && distance < 0.1 ? 0 : Math.max(1 - pull / distance - 2 * zoom, decay)
        m.x = m.anchor.x + dx * keep
        m.y = m.anchor.y + dy * keep
      }
      // Let a moving or newly visible unit yield to a stationary neighbour.
      return (1 + Math.min(7, travel * 0.75)) / (1 + stretch * stretch)
    })
    if (settled) return

    const fresh = !previous.size
    for (let pass = 0; pass < (fresh ? 32 : 16); pass++) {
      let moved = false
      for (let i = 0; i < markers.length; i++) {
        const a = markers[i]
        for (let j = 0; j < i; j++) {
          const b = markers[j]
          let dx = a.x - b.x,
            dy = a.y - b.y
          const min = a.radius + b.radius + 6
          const d2 = dx * dx + dy * dy
          if (d2 >= (min - 0.01) ** 2) continue
          if (!d2) {
            dx = Math.sin(i * 2.4)
            dy = Math.cos(i * 2.4)
          }
          const d = Math.sqrt(d2) || 1
          const u = (min - d) / d
          let x = dx * u,
            y = dy * u
          // When the real tracks cross head-on, slide past instead of pinning the
          // badges on the wrong sides of one another. Break a perfect tie consistently.
          const rx = a.anchor.x - b.anchor.x
          const ry = a.anchor.y - b.anchor.y
          if (!pass && !fresh && dx * rx + dy * ry < 0) {
            const turn = Math.sign(dx * ry - dy * rx) || 1
            const motion = Math.max(0, mobility[i] + mobility[j] - 2)
            const slip = turn * Math.min(0.24, (2 * motion) / min)
            x -= dy * slip
            y += dx * slip
          }
          const part = b.a.kind === 'boss' ? 1 : mobility[i] / (mobility[i] + mobility[j])
          a.x += x * part
          a.y += y * part
          b.x -= x * (1 - part)
          b.y -= y * (1 - part)
          moved = true
        }
      }
      if (!moved) break
    }
    previous.clear()
    for (const m of markers) previous.set(m.a.id, m)
  }
}

const glyphPaths = new Map<string, Path2D>()
/** Which candidate place each ruler and ring label took on a canvas in the last frame. */
const settled = new WeakMap<HTMLCanvasElement, Map<string, number>>()
/** Previous label anchor per unit on a canvas so exact-mode labels don't flicker during playback. */
const labelMemory = new WeakMap<HTMLCanvasElement, Map<string, Point>>()
export function draw(c: HTMLCanvasElement, view: View) {
  const { t, f, roster: r, names, focus, zoom, pan, bounds } = view
  const w = c.clientWidth,
    h = c.clientHeight,
    dpr = Math.min(2, window.devicePixelRatio)
  const ctx = c.getContext('2d')!
  if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
    c.width = Math.floor(w * dpr)
    c.height = Math.floor(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const { scale, ox, oy, pos, at } = projection(w, h, bounds, zoom, pan)
  const layer = bounds ? view.layer : undefined
  const mapRect = layer ? screenRect(layer.map, pos) : undefined
  fieldBase(
    ctx,
    w,
    h,
    layer ? pos({ x: 0, y: 0 }).x : ox,
    layer ? pos({ x: 0, y: 0 }).y : oy,
    scale,
    view.theme,
    layer,
    mapRect,
  )
  const exact = view.precision || scale < 1.4
  const markers: Marker[] = []
  if (!bounds || !w || !h) {
    view.badges([], t, scale)
    return markers
  }
  const arc = (x: number, y: number, radius: number, portion = 1) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, -Math.PI / 2, tau * portion - Math.PI / 2)
  }
  const line = (a: Point, b: Point) => {
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  function text(
    value: string,
    x: number,
    y: number,
    fill: string,
    font = '600 12px "Microsoft YaHei",sans-serif',
  ) {
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(7,13,18,.85)'
    if (currentLocale() === 'zh-TW') value = localized(value)
    ctx.strokeText(value, x, y)
    ctx.fillStyle = fill
    ctx.fillText(value, x, y)
  }
  for (const m of view.marksVisible ? flags(f, t) : []) {
    const p = pos(m)
    if (p.x < -15 || p.x > w + 15 || p.y < -15 || p.y > h + 15) continue
    const tint = worldColors[m.icon] ?? '#eee7d3'
    ctx.save()
    const flare = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 24)
    flare.addColorStop(0, tint + '57')
    flare.addColorStop(1, tint + '00')
    ctx.fillStyle = flare
    ctx.fillRect(p.x - 24, p.y - 24, 48, 48)
    arc(p.x, p.y, 13)
    ctx.strokeStyle = tint + 'b7'
    ctx.lineWidth = 1
    ctx.stroke()
    text(
      worldSymbols[m.icon] ?? String(m.icon + 1),
      p.x,
      p.y + 5,
      tint,
      'bold 16px "Segoe UI Symbol",sans-serif',
    )
    ctx.restore()
  }
  const raid = r.team.length > 12
  const bosses = f.actors.filter((a) => a.kind === 'boss')
  const badge = (a: Actor) => (bosses.length > 1 && a.kind === 'boss' ? bosses.indexOf(a) + 1 : 0)
  const markerColor = (a: Actor) => (badge(a) ? bossTint(badge(a) - 1) : color(a))
  for (const { a, s, index, dead, stale } of unitsAt(f, t, view.life, view.adds)) {
    const boss = a.kind === 'boss',
      small = a.kind === 'enemy'
    const anchor = pos(s)
    const radius = exact
      ? boss
        ? 7
        : small
          ? 2
          : 4
      : boss
        ? 19
        : small
          ? 6
          : raid
            ? Math.min(15, Math.max(10, 10 + (zoom - 1) * 2))
            : 14
    markers.push({ ...anchor, a, s, index, anchor, radius, dead, stale })
    if (
      boss &&
      !dead &&
      !stale &&
      (!focus || bosses.length === 1 || focus === a.id || !r.isBoss(focus))
    ) {
      ctx.save()
      ctx.translate(anchor.x, anchor.y)
      for (const yards of [10, 20]) {
        const rad = scale * yards
        arc(0, 0, rad)
        ctx.strokeStyle = yards === 10 ? markerColor(a) + '69' : markerColor(a) + '36'
        ctx.lineWidth = 1
        ctx.setLineDash(yards === 10 ? [5, 5] : [2, 6])
        ctx.stroke()
        ctx.setLineDash([])
        for (let i = 0; i < 48; i++) {
          ctx.rotate(tau / 48)
          ctx.fillStyle = i % 6 === 0 ? '#ffd69387' : '#d8dbbd42'
          ctx.fillRect(-0.6, rad - 2, 1.2, i % 6 === 0 ? 6 : 3)
        }
      }
      ctx.restore()
    }
    if (view.trails && !small && !dead) {
      ctx.save()
      ctx.lineCap = 'round'
      let last = anchor,
        prev = s
      for (let j = index; j >= 0 && a.samples[j].t >= t - 6; j--) {
        const item = a.samples[j],
          p = pos(item)
        if (prev.t - item.t > 4 || Math.hypot(item.x - prev.x, item.y - prev.y) > 38) break
        ctx.globalAlpha = 0.68 * (1 - (t - item.t) / 6)
        ctx.strokeStyle = markerColor(a)
        ctx.lineWidth = focus === a.id ? 3.5 : 2
        line(p, last)
        last = p
        prev = item
      }
      ctx.restore()
    }
  }
  if (view.spread) {
    // Each ring has half the chosen distance as radius, so two rings overlap exactly when
    // their owners stand closer than that distance. Recorded positions, never the nudged badges.
    const alive = markers.filter(recentPlayer)
    for (const m of alive)
      m.close = alive.some(
        (o) => o !== m && Math.hypot(o.s.x - m.s.x, o.s.y - m.s.y) < view.spread!,
      )
    const ring = (view.spread / 2) * scale
    ctx.save()
    for (const m of alive) {
      arc(m.anchor.x, m.anchor.y, ring)
      ctx.fillStyle = m.close ? 'rgba(255,107,89,.16)' : 'rgba(120,226,190,.06)'
      ctx.fill()
      ctx.strokeStyle = m.close ? 'rgba(255,132,110,.92)' : 'rgba(120,226,190,.5)'
      ctx.lineWidth = m.close ? 1.6 : 1
      ctx.setLineDash(m.close ? [] : [3, 4])
      ctx.stroke()
    }
    ctx.restore()
  }
  // Rulers and range rings go under the badges. Their labels are settled last, on top.
  const overlay = view.measure
  const en = language()
  const shade = 'rgba(7,13,18,.62)'
  // `at` lists places for a label, best first, given half the label's width.
  const tags: {
    key: string
    text: string
    tint: string
    n: number
    at: (side: number) => Point[]
    faded: boolean
  }[] = []
  const rule = (a: Point, b: Point, tint: string, dash: number[] = []) => {
    ctx.strokeStyle = shade
    ctx.lineWidth = 4.4
    line(a, b)
    ctx.setLineDash(dash)
    ctx.strokeStyle = tint
    ctx.lineWidth = 2
    line(a, b)
    ctx.setLineDash([])
  }
  // A dot marks an end on a unit, a cross an end pinned to the map.
  const cap = (p: Point, tint: string, pinned: boolean) => {
    if (pinned) {
      for (const [width, ink] of [
        [4.4, shade],
        [1.8, tint],
      ] as const) {
        ctx.strokeStyle = ink
        ctx.lineWidth = width
        line({ x: p.x - 5.5, y: p.y }, { x: p.x + 5.5, y: p.y })
        line({ x: p.x, y: p.y - 5.5 }, { x: p.x, y: p.y + 5.5 })
      }
      return
    }
    arc(p.x, p.y, 3.6)
    ctx.fillStyle = tint
    ctx.fill()
    ctx.strokeStyle = '#070d12'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  if (overlay) {
    ctx.save()
    ctx.lineCap = 'round'
    for (const ring of overlay.rings) {
      const got = reach(ring, markers)
      if (!got) continue
      const tint = tints[ring.slot % tints.length],
        c = pos(got.at),
        rad = ring.radius * scale
      for (const u of got.inside) (u as Marker).inside ??= tint
      ctx.globalAlpha = got.faded ? 0.45 : 1
      arc(c.x, c.y, rad)
      ctx.fillStyle = tint + '1f'
      ctx.fill()
      ctx.strokeStyle = shade
      ctx.lineWidth = 3.6
      ctx.stroke()
      ctx.strokeStyle = tint
      ctx.lineWidth = 1.7
      ctx.setLineDash([7, 5])
      ctx.stroke()
      ctx.setLineDash([])
      if (!got.unit) cap(c, tint, true)
      // Nothing to label when the whole ring is outside the picture.
      const off = Math.hypot(Math.max(-c.x, 0, c.x - w), Math.max(54 - c.y, 0, c.y - (h - 46)))
      if (off > rad) continue
      const slant = rad * Math.SQRT1_2
      tags.push({
        key: 'ring' + ring.slot,
        text:
          (ring.label ? cardName(ring.label, en) + ' ' : '') +
          yd(ring.radius, en) +
          ' · ' +
          reachText(got, en),
        tint,
        n: ring.slot + 1,
        // Above and below the ring, then beside it, then along the inside of its outline:
        // a ring larger than the picture still has part of its outline in view.
        at: (side) => [
          { x: c.x, y: c.y - rad - 15 },
          { x: c.x, y: c.y + rad + 15 },
          { x: c.x + slant + side * 0.7, y: c.y - slant - 13 },
          { x: c.x - slant - side * 0.7, y: c.y - slant - 13 },
          { x: c.x + slant + side * 0.7, y: c.y + slant + 13 },
          { x: c.x - slant - side * 0.7, y: c.y + slant + 13 },
          { x: c.x + rad + side + 8, y: c.y },
          { x: c.x - rad - side - 8, y: c.y },
          ...[9, 3, 10, 8, 11, 7, 1, 5, 0, 6, 2, 4].map((hour) => {
            const turn = (hour * Math.PI) / 6
            return {
              x: c.x + Math.cos(turn) * Math.max(0, rad - 16 - Math.abs(Math.cos(turn)) * side),
              y: c.y + Math.sin(turn) * (rad - 16),
            }
          }),
        ],
        faded: got.faded,
      })
    }
    for (const ruler of overlay.rulers) {
      const got = span(ruler, markers)
      if (!got) continue
      const tint = tints[ruler.slot % tints.length],
        a = pos(got.a),
        b = pos(got.b)
      ctx.globalAlpha = got.faded ? 0.45 : 1
      rule(a, b, tint)
      cap(a, tint, !('id' in ruler.a))
      cap(b, tint, !('id' in ruler.b))
      // Label the part that is in the picture, beside the line.
      const part = clip(a, b, [8, 58, w - 8, h - 50])
      if (!part) continue
      const along = (k: number) => ({
        x: part[0].x + (part[1].x - part[0].x) * k,
        y: part[0].y + (part[1].y - part[0].y) * k,
      })
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      let nx = ((b.y - a.y) / length) * 16,
        ny = (-(b.x - a.x) / length) * 16
      if (ny > 0) {
        nx = -nx
        ny = -ny
      }
      tags.push({
        key: 'rule' + ruler.slot,
        text: got.yards.toFixed(1) + (en ? ' yd' : ' 码'),
        tint,
        n: ruler.slot + 1,
        // Beside the middle of the line, the upper side first; then nearer either end and
        // further out, for when badges are in the way.
        at: () =>
          [0.5, 0.32, 0.68].flatMap((k) =>
            [1, -1, 2.2, -2.2].map((out) => {
              const p = along(k)
              return { x: p.x + nx * out, y: p.y + ny * out }
            }),
          ),
        faded: got.faded,
      })
    }
    ctx.restore()
  }
  // Only separate the badges. Dots and thin leaders keep the recorded positions visible.
  markers.sort((a, b) => b.radius - a.radius)
  view.badges(exact ? [] : markers, t, scale)
  const byId = new Map(markers.map((m) => [m.a.id, m]))
  const casts = r.spells.filter(
    (e) =>
      (e.kind === 'cast' || (e.kind === 'debuff' && !e.extra)) &&
      e.t > t - 1.2 &&
      e.t <= t &&
      byId.get(e.dst)?.a.kind === 'player',
  )
  for (const e of casts) {
    const a = byId.get(e.src),
      b = byId.get(e.dst)
    if (!a || !b || a.stale || b.stale || a.dead || b.dead) continue
    ctx.save()
    ctx.strokeStyle = '#ff987f'
    ctx.lineWidth = 1.6
    ctx.setLineDash([4, 4])
    line(a.anchor, b.anchor)
    ctx.restore()
  }
  const targets = new Set(casts.map((c) => c.dst))
  const blocked: Box[] = markers.map((m) => [
    m.x - m.radius - 3,
    m.y - m.radius - 3,
    m.x + m.radius + 3,
    m.y + m.radius + 3,
  ])

  // The header, the cue row, the compass and the floor bar cover these parts of the canvas.
  const panels: Box[] = [
    [0, 0, w, 54],
    [0, h - 46, w, h],
    [w - 70, 50, w, 135],
  ]
  if (layer && w > 540) panels.push([0, h - (w > 760 ? 210 : 183), w > 760 ? 168 : 122, h])
  if (overlay?.avoid) panels.push(...overlay.avoid)
  blocked.push(...panels)
  // Keep the tracked spawn visible even among units sharing its coordinates.
  const tracked = view.spawn?.id
  if (tracked) {
    const index = markers.findIndex(m => m.a.id === tracked)
    if (index >= 0) markers.push(...markers.splice(index, 1))
  }
  // Plan labels in priority order (Boss -> focused/tracked -> targeted -> living -> dead/stale)
  // so important callouts win tight space, then draw in 3 passes: leader lines -> markers -> labels.
  const prevLabels = labelMemory.get(c) ?? new Map<string, Point>()
  labelMemory.set(c, prevLabels)
  const nextLabels = new Map<string, Point>()
  type PlannedLabel = {
    m: Marker
    title: string
    font: string
    ink: string
    tx: number
    ty: number
    half: number
    alpha: number
  }
  const planned: PlannedLabel[] = []
  const rankMarker = (m: Marker) => {
    if (m.a.kind === 'boss') return 0
    if (m.a.id === focus || m.a.id === tracked) return 1
    if (targets.has(m.a.id)) return 2
    if (!m.dead && !m.stale) return 3
    return 4
  }
  const labelOrder = [...markers].sort((a, b) => rankMarker(a) - rankMarker(b))
  const overlaps = (tx: number, ty: number, half: number) =>
    blocked.some(([l, u, r2, b]) => tx + half > l && tx - half < r2 && ty + 8 > u && ty - 8 < b)
  const insideScreen = (tx: number, ty: number, half: number) =>
    tx - half >= 1 && tx + half <= w - 1 && ty >= 10 && ty <= h - 9
  for (const m of labelOrder) {
    const { a, s, x, y, radius: rad, dead, stale } = m
    const boss = a.kind === 'boss',
      active = a.id === focus || a.id === tracked,
      small = a.kind === 'enemy'
    if (x < -rad || x > w + rad || y < -rad || y > h + rad) continue
    if (!(active || (boss && (exact || (!dead && !stale))) || targets.has(a.id) || (names && !small)))
      continue
    const hp = dead ? 0 : Math.max(0, Math.min(1, s.hp / s.max))
    const tone = dead ? '#999ea6' : markerColor(a)
    const lowTone = tone.toLowerCase()
    const ink = active ? '#fff' : lowTone === '#0070dd' || lowTone === '#0070de' ? '#61afff' : tone
    const title =
      (view.spawn?.id === a.id ? view.spawn.label : r.name(a.id)) +
      (boss || active ? '  ' + Math.round(hp * 100) + '%' : '') +
      (dead ? ' †' : stale ? ' ···' : '')
    const font = '600 ' + (raid && !boss ? 11 : 12) + 'px "Microsoft YaHei", sans-serif'
    ctx.font = font
    const half = ctx.measureText(title).width / 2 + 3,
      side = half + rad + 7
    const place = (tx: number, ty: number) => {
      const box: Box = [tx - half, ty - 8, tx + half, ty + 8]
      blocked.push(box)
      m.labelBox = box
      nextLabels.set(a.id, { x: tx, y: ty })
      planned.push({ m, title, font, ink, tx, ty, half, alpha: stale ? 0.56 : 1 })
    }
    // Temporal hysteresis in exact mode: keep the previous frame's spot if still clear and nearby.
    const remembered = exact ? prevLabels.get(a.id) : undefined
    if (
      remembered &&
      Math.hypot(remembered.x - x, remembered.y - y) <= Math.max(88, side + 40) &&
      insideScreen(remembered.x, remembered.y, half) &&
      !overlaps(remembered.x, remembered.y, half)
    ) {
      place(remembered.x, remembered.y)
      continue
    }
    const positions = [
      [0, -rad - 14],
      [0, rad + 16],
      [side, 0],
      [-side, 0],
      [side, -rad - 7],
      [-side, rad + 7],
      [side, rad + 7],
      [-side, -rad - 7],
    ]
    if (!boss) positions.reverse()
    let labeled = false
    for (let i = 0; i < positions.length; i++) {
      const tx = x + positions[i][0],
        ty = y + positions[i][1]
      if (!insideScreen(tx, ty, half)) continue
      if (overlaps(tx, ty, half) && !(!exact && (active || boss) && i === positions.length - 1))
        continue
      place(tx, ty)
      labeled = true
      break
    }
    if (!labeled && exact && (!small || active)) {
      const spot = exactLabel(x, y, half, w, h, blocked)
      if (spot) place(spot.x, spot.y)
    }
  }
  labelMemory.set(c, nextLabels)

  // Pass 1: Draw leader lines under markers and text, stopping cleanly at the text box edge.
  if (exact) {
    for (const { m, ink, tx, ty, half, alpha } of planned) {
      const { x, y, radius: rad } = m
      const dx = tx - x,
        dy = ty - y
      const dist = Math.hypot(dx, dy)
      if (dist <= rad + 6) continue
      const sx = dx ? half / Math.abs(dx) : Infinity
      const sy = dy ? 9 / Math.abs(dy) : Infinity
      const trim = Math.min(sx, sy)
      const ex = tx - dx * trim,
        ey = ty - dy * trim
      const len = Math.hypot(ex - x, ey - y)
      if (len <= rad + 2) continue
      const start = { x: x + (rad * (ex - x)) / len, y: y + (rad * (ey - y)) / len }
      const end = { x: ex, y: ey }
      ctx.save()
      ctx.globalAlpha = alpha * 0.72
      ctx.strokeStyle = 'rgba(7,13,18,.82)'
      ctx.lineWidth = 2.6
      line(start, end)
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.1
      line(start, end)
      ctx.restore()
    }
  }

  // Pass 2: Draw markers/dots.
  for (const m of markers) {
    const { a, s, x, y, anchor, radius: rad, dead, stale } = m
    const boss = a.kind === 'boss',
      active = a.id === focus || a.id === tracked,
      small = a.kind === 'enemy'
    const tone = dead ? '#999ea6' : markerColor(a)
    ctx.save()
    ctx.globalAlpha = stale ? 0.56 : 1
    if (Math.hypot(anchor.x - x, anchor.y - y) > 2) {
      ctx.strokeStyle = tone
      ctx.lineWidth = 1
      line(anchor, m)
      arc(anchor.x, anchor.y, 2)
      ctx.fillStyle = tone
      ctx.fill()
    }
    if (!dead && targets.has(a.id)) {
      arc(x, y, rad + 5)
      ctx.strokeStyle = '#ff845b'
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    const hp = dead ? 0 : Math.max(0, Math.min(1, s.hp / s.max))
    if (m.close && !exact) {
      // The true-size ring can hide under the badge when zoomed out. Flag the badge as well.
      arc(x, y, rad + 5)
      ctx.strokeStyle = '#ff6b59'
      ctx.lineWidth = 2
      ctx.setLineDash([3, 3])
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (m.inside) {
      arc(x, y, rad + (m.close && !exact ? 8.5 : exact ? 4 : 5))
      ctx.strokeStyle = m.inside
      ctx.lineWidth = 2
      ctx.stroke()
    }
    if (active) {
      arc(x, y, rad + 9)
      ctx.strokeStyle = a.id === tracked ? '#ffd56b' : '#fff'
      ctx.lineWidth = a.id === tracked ? 2.5 : 1.5
      ctx.stroke()
    }
    if (exact) {
      arc(x, y, rad)
      ctx.fillStyle = tone
      ctx.fill()
      ctx.strokeStyle = '#070d18'
      ctx.lineWidth = 1.5
      ctx.stroke()
      if (dead) {
        ctx.strokeStyle = '#efedf2'
        line({ x: x - rad, y: y - rad }, { x: x + rad, y: y + rad })
        line({ x: x + rad, y: y - rad }, { x: x - rad, y: y + rad })
      }
    } else {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-s.facing)
      ctx.beginPath()
      ctx.moveTo(0, -rad - (boss ? 13 : 9))
      ctx.lineTo(-5, -rad - 2)
      ctx.lineTo(5, -rad - 2)
      ctx.closePath()
      ctx.fillStyle = tone
      if (!dead && !small) ctx.fill()
      ctx.restore()
      arc(x, y, rad + 2)
      ctx.shadowBlur = boss ? 20 : 10
      ctx.shadowColor = tone + '92'
      ctx.fillStyle = '#091018'
      ctx.fill()
      ctx.shadowBlur = 0
      arc(x, y, rad)
      ctx.strokeStyle = '#333e4b'
      ctx.lineWidth = 2.5
      ctx.stroke()
      arc(x, y, rad, hp)
      ctx.strokeStyle = tone
      ctx.stroke()
      arc(x, y, rad - 3)
      ctx.fillStyle = tone
      ctx.fill()
      const img = view.art(a)
      if (!dead && badge(a)) {
        arc(x, y, rad - 3)
        ctx.fillStyle = '#241924'
        ctx.fill()
        text(String(badge(a)), x, y + 6, tone, '700 19px Georgia,serif')
      } else if (!dead && img && img.complete && img.naturalWidth > 0) {
        ctx.save()
        arc(x, y, rad - 2)
        ctx.clip()
        ctx.drawImage(img, x - rad + 1, y - rad + 1, rad * 2 - 2, rad * 2 - 2)
        ctx.restore()
      } else {
        ctx.save()
        const size = (rad - 3) * 1.58
        ctx.translate(x - size / 2, y - size / 2)
        ctx.scale(size / 24, size / 24)
        ctx.fillStyle = boss ? '#4b1010' : '#101820'
        const d = glyph(a)
        if (!glyphPaths.has(d)) glyphPaths.set(d, new Path2D(d))
        if (dead) {
          ctx.strokeStyle = '#292b33'
          ctx.lineWidth = 3
          line({ x: 4, y: 4 }, { x: 20, y: 20 })
          line({ x: 20, y: 4 }, { x: 4, y: 20 })
        } else if (!small) ctx.fill(glyphPaths.get(d)!, 'evenodd')
        ctx.restore()
      }
    }
    ctx.restore()
  }

  // Pass 3: Draw labels on top of all markers and leader lines.
  for (const { title, font, ink, tx, ty, alpha } of planned) {
    ctx.save()
    ctx.globalAlpha = alpha
    text(title, tx, ty + 4, ink, font)
    ctx.restore()
  }
  const unit = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((n) => n * scale > 43) || 1000
  const len = unit * scale
  ctx.strokeStyle = '#bccbd5ab'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(20, h - 23)
  ctx.lineTo(20, h - 18)
  ctx.lineTo(20 + len, h - 18)
  ctx.lineTo(20 + len, h - 23)
  ctx.stroke()
  text(
    unit + (language() ? ' yd' : ' 码'),
    20 + len / 2,
    h - 26,
    '#c0ccd3',
    '11px "Microsoft YaHei"',
  )
  if (overlay) {
    const tagFont = '600 12px "Microsoft YaHei",sans-serif'
    const measureLabel = (value: string, x: number, y: number, tint: string, n = 0) => {
      if (currentLocale() === 'zh-TW') value = localized(value)
      ctx.font = tagFont
      const wide = ctx.measureText(value).width + (n ? 34 : 18),
        left = x - wide / 2
      ctx.beginPath()
      if (ctx.roundRect) ctx.roundRect(left, y - 10, wide, 20, 4)
      else ctx.rect(left, y - 10, wide, 20)
      ctx.fillStyle = 'rgba(9,13,19,.92)'
      ctx.fill()
      ctx.strokeStyle = tint
      ctx.lineWidth = 1
      ctx.stroke()
      if (n) {
        ctx.beginPath()
        if (ctx.roundRect) ctx.roundRect(left + 4.5, y - 6.5, 13, 13, 3)
        else ctx.rect(left + 4.5, y - 6.5, 13, 13)
        ctx.fillStyle = tint
        ctx.fill()
        ctx.font = '700 10px "Segoe UI",Arial,sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#0b1018'
        ctx.fillText(String(n), left + 11, y + 3.5)
        ctx.font = tagFont
      }
      ctx.textAlign = 'left'
      ctx.fillStyle = '#f6f2e8'
      ctx.fillText(value, left + (n ? 22 : 9), y + 4.3)
    }
    const half = (value: string, n = 0) => {
      if (currentLocale() === 'zh-TW') value = localized(value)
      ctx.font = tagFont
      return (ctx.measureText(value).width + (n ? 34 : 18)) / 2
    }
    ctx.save()
    ctx.lineCap = 'round'
    const hot = overlay.tool ? byId.get(overlay.aim?.id ?? '') : undefined
    if (hot) {
      // The unit a click would attach to.
      arc(hot.x, hot.y, hot.radius + 7)
      ctx.strokeStyle = shade
      ctx.lineWidth = 3.4
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.setLineDash([4, 3.5])
      ctx.stroke()
      ctx.setLineDash([])
    }
    const aim = overlay.aim ? (hot ? hot.anchor : overlay.aim) : undefined
    // The read-out beside the pointer is drawn last, over the labels.
    let floating: { value: string; p: Point } | undefined
    const float = (value: string, p: Point) => {
      // No read-out while the pointer rests in the header or cue strips.
      if (p.y >= 54 && p.y <= h - 46) floating = { value, p }
    }
    const from = overlay.tool === 'measure' && overlay.pending && locate(overlay.pending, markers)
    if (from) {
      const a = pos(from.spot)
      if (aim && overlay.aim) {
        rule(a, aim, '#fff', [6, 6])
        if (!hot) cap(aim, '#fff', true)
        float(
          yards(from.spot, hot ? hot.s : at(overlay.aim)).toFixed(1) + (en ? ' yd' : ' 码'),
          aim,
        )
      }
      cap(a, '#fff', !from.unit)
      arc(a.x, a.y, 8.5)
      ctx.strokeStyle = '#ffffffd9'
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
    if (overlay.tool === 'ring' && aim) {
      // The ring the next click would place.
      arc(aim.x, aim.y, overlay.radius * scale)
      ctx.fillStyle = '#ffffff0d'
      ctx.fill()
      ctx.strokeStyle = shade
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.strokeStyle = '#ffffffc9'
      ctx.lineWidth = 1.3
      ctx.setLineDash([3, 5])
      ctx.stroke()
      ctx.setLineDash([])
      if (!hot) cap(aim, '#fff', true)
      float(yd(overlay.radius, en), aim)
    }
    // Labels keep off the panels above the canvas first, then off badges and names when they can.
    // A label stays where it settled last frame while that place is still free, so it does not hop.
    const last = settled.get(c) ?? new Map<string, number>()
    settled.set(c, last)
    for (const key of last.keys()) if (!tags.some((tag) => tag.key === key)) last.delete(key)
    for (const tag of tags) {
      const side = half(tag.text, tag.n)
      const spots = tag
        .at(side)
        .flatMap((p) => [p, { x: p.x, y: p.y - 24 }, { x: p.x, y: p.y + 24 }])
      const clear = (p: Point, boxes: Box[]) =>
        p.x - side >= 4 &&
        p.x + side <= w - 4 &&
        p.y >= 66 &&
        p.y <= h - 58 &&
        !boxes.some(
          ([l, u, r, b]) => p.x + side > l && p.x - side < r && p.y + 11 > u && p.y - 11 < b,
        )
      const open = (p: Point) => clear(p, blocked) && clear(p, panels)
      // How much of a label would lie over badges, names and other labels.
      const covered = (p: Point) =>
        blocked.reduce(
          (sum, [l, u, r, b]) =>
            sum +
            Math.max(0, Math.min(p.x + side, r) - Math.max(p.x - side, l)) *
              Math.max(0, Math.min(p.y + 11, b) - Math.max(p.y - 11, u)),
          0,
        )
      const was = last.get(tag.key) ?? -1
      let at = spots[was] && open(spots[was]) ? was : spots.findIndex(open)
      if (at < 0) {
        // Nowhere is free: stay off the panels and cover as little as possible.
        let least = Infinity
        spots.forEach((p, i) => {
          if (!clear(p, panels)) return
          const cost = covered(p) - (i === was ? 60 : 0)
          if (cost < least) {
            least = cost
            at = i
          }
        })
      }
      if (at < 0) last.delete(tag.key)
      else last.set(tag.key, at)
      const spot = spots[at] ?? {
        x: Math.max(side + 4, Math.min(w - side - 4, spots[0].x)),
        y: Math.max(66, Math.min(h - 58, spots[0].y)),
      }
      const box: Box = [spot.x - side, spot.y - 11, spot.x + side, spot.y + 11]
      blocked.push(box)
      panels.push(box)
      ctx.globalAlpha = tag.faded ? 0.6 : 1
      measureLabel(tag.text, spot.x, spot.y, tag.tint, tag.n)
    }
    ctx.globalAlpha = 1
    if (floating) {
      const { value, p } = floating,
        side = half(value)
      measureLabel(
        value,
        Math.max(side + 4, Math.min(w - side - 4, p.x + side + 14)),
        Math.max(68, Math.min(h - 58, p.y + 24)),
        '#ffffffb0',
      )
    }
    ctx.restore()
  }
  return markers
}
/** The part of a segment inside a box (Liang–Barsky), or nothing when it misses the box. */
export function clip(a: Point, b: Point, [left, top, right, bottom]: Box): [Point, Point] | null {
  const dx = b.x - a.x,
    dy = b.y - a.y
  let lo = 0,
    hi = 1
  for (const [p, q] of [
    [-dx, a.x - left],
    [dx, right - a.x],
    [-dy, a.y - top],
    [dy, bottom - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const u = q / p
    if (p < 0) lo = Math.max(lo, u)
    else hi = Math.min(hi, u)
    if (lo > hi) return null
  }
  return [
    { x: a.x + dx * lo, y: a.y + dy * lo },
    { x: a.x + dx * hi, y: a.y + dy * hi },
  ]
}
/** Yards from a player to the nearest living boss on screen, from recorded positions. */
export function bossDistance(m: Marker, all: Marker[]) {
  if (m.a.kind !== 'player') return
  let best: number | undefined
  for (const o of all)
    if (o.a.kind === 'boss' && !o.dead && !o.stale) {
      const d = Math.hypot(o.s.x - m.s.x, o.s.y - m.s.y)
      if (best === undefined || d < best) best = d
    }
  return best
}
export function tooltip(m: Marker, t: number, r: Roster, all: Marker[] = []) {
  const range = m.dead ? undefined : bossDistance(m, all)
  return (
    r.name(m.a.id) +
    ' · ' +
    (m.dead ? (language() ? 'Dead' : '阵亡') : fmt(m.s.hp) + ' / ' + fmt(m.s.max)) +
    ' · ' +
    (t - m.s.t).toFixed(1) +
    (language() ? 's ago' : ' 秒前采样') +
    (range === undefined
      ? ''
      : language()
        ? ' · ' + range.toFixed(1) + ' yd to boss'
        : ' · 距首领 ' + range.toFixed(1) + ' 码') +
    ' · X ' +
    m.s.x.toFixed(1) +
    '  Y ' +
    m.s.y.toFixed(1)
  )
}
