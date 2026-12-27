import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { clock } from './analysis.ts'
import {
  box,
  diamond,
  drawLane,
  fit,
  gridLines,
  isPicked,
  shown,
  xOf,
  type Look,
  type Mark,
  type View,
} from './castMarks.ts'
import { period } from './CastParts.tsx'
import { language } from './locale.ts'
import type { LogEvent } from './model.ts'

export type Stretch = ReturnType<typeof useStretch>
/** The part of the fight that is open. */
export function useStretch(duration: number, first: () => [number, number]) {
  const [[from, to], change] = useState(() => fit(...first(), duration))
  return {
    from,
    to,
    full: from === 0 && to === duration,
    set: (a: number, b: number) => change(fit(a, b, duration)),
    reset: () => change([0, duration]),
  }
}
/** Moves the open part no more than it takes to see a moment with a second of air around it. */
export function bring({ from, to, set }: Stretch, at: number) {
  const span = to - from
  if (at < from) set(Math.floor(at - 1), Math.floor(at - 1) + span)
  else if (at > to) set(Math.ceil(at + 1) - span, Math.ceil(at + 1))
}
/** The width of the tracks, which every place in them is counted from. The page of somebody without
 * casts has none. They are measured as soon as they are `there`. */
export function useWidth(there = true) {
  const area = useRef<HTMLDivElement>(null)
  const [width, measure] = useState(0)
  useLayoutEffect(() => {
    if (!there) return
    const read = () => measure(area.current!.clientWidth)
    read()
    const observer = new ResizeObserver(read)
    observer.observe(area.current!)
    return () => observer.disconnect()
  }, [there])
  return [area, width] as const
}

/** One row of marks, or whatever `body` draws in a taller one. */
export type Lane = {
  key: string
  label: ReactNode
  marks: Mark[]
  height?: number
  /** Drawn in place of the marks, which then only answer to the pointer. */
  body?: ReactNode
  /** Drawn behind the marks. */
  under?: ReactNode
  /** The middle of whatever it says there, which leaves no room for the picture of a target. */
  taken?: number[]
}
export type LaneGroup = { key: string; title: ReactNode; extra?: ReactNode; lanes: Lane[] }
const LEAD = 22
const LANE = 26
const GAP = 6

function Track({ lane, v, picked }: { lane: Lane; v: View; picked?: number }) {
  const { paths, drawn, icons } = drawLane(lane.marks, v, false, lane.taken)
  const ring = drawn.find((d) => isPicked(d.mark, picked))
  return (
    <>
      <svg width={v.width} height={LANE} aria-hidden="true">
        {paths.map(([look, d]) => (
          <path key={look} className={'ct-m-' + look} d={d} />
        ))}
        {ring && (
          <rect
            className="ct-ring"
            x={ring.left - 2.5}
            y={3.5}
            width={ring.right - ring.left + 5}
            height={19}
            rx={2}
          />
        )}
      </svg>
      {icons.map(({ x, src }, i) => (
        <img key={i} className="ct-aim" src={src} alt="" style={{ left: x }} />
      ))}
    </>
  )
}
/** What the lanes really show, for a legend: bars and pictures give way where it gets crowded. */
export function seenIn(lanes: Lane[], v: View) {
  const looks = new Set<string>()
  let aim: string | undefined
  for (const { marks, taken } of lanes) {
    const { paths, icons } = drawLane(marks, v, false, taken)
    for (const [look] of paths) looks.add(look.endsWith(' is-trail') ? 'trail' : look)
    aim ??= icons[0]?.src
  }
  return { looks, aim }
}
/** Hatching over the time a member was dead. */
export function Dead({ dead, v }: { dead: [number, number][]; v: View }) {
  return dead.map(([a, b]) => {
    const left = Math.max(0, xOf(v, a)),
      right = Math.min(v.width, xOf(v, b))
    return right > left && <div key={a} className="ct-dead" style={{ left, width: right - left }} />
  })
}
export function Axis({ v }: { v: View }) {
  // The end of the open part has a label of its own.
  const lines = gridLines(v).filter((t) => xOf(v, t) <= v.width - 60)
  return (
    <div className="ct-axis" aria-hidden="true">
      <span className="is-first">{clock(v.from)}</span>
      {lines.map((t) => (
        <span key={t} style={{ left: xOf(v, t) }}>
          {clock(t)}
        </span>
      ))}
      <span className="is-last">{clock(v.to)}</span>
    </div>
  )
}

/**
 * Lanes over one time axis. The marks are no elements of their own. The layer above them finds the
 * one under the pointer and is a single stop for the keyboard, with arrows from mark to mark.
 */
export function Lanes({
  label,
  groups,
  order,
  stretch,
  duration,
  picked,
  pick,
  play,
  say,
  over,
  area,
  width,
  hold,
}: {
  label: string
  groups: LaneGroup[]
  /** The marks that left and right walk through, those outside the open part included. */
  order: Mark[]
  stretch: Stretch
  duration: number
  picked?: number
  pick: (m: Mark) => void
  play: (m: Mark) => void
  say: (m: Mark) => string
  /** Lines and flags across all lanes. */
  over?: ReactNode
  area: RefObject<HTMLDivElement | null>
  width: number
  /** The least height while the open part is on the move, so that the page below stays put. */
  hold?: number
}) {
  const v = { from: stretch.from, to: stretch.to, width }
  const [tip, hint] = useState<{ x: number; y: number; mark: Mark }>()
  const places: { lane: Lane; top: number; height: number }[] = []
  let top = 0
  groups.forEach((g, i) => {
    top += (i ? GAP : 0) + LEAD
    for (const lane of g.lanes) {
      const height = lane.height ?? LANE
      places.push({ lane, top, height })
      top += height
    }
  })
  const find = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const { left, top } = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - left,
      y = e.clientY - top
    const place = places.find((p) => y >= p.top && y < p.top + p.height)
    let mark: Mark | undefined
    let near = 12
    for (const m of place?.lane.marks ?? []) {
      if (!shown(m, v)) continue
      const a = xOf(v, m.start) - 2,
        b = xOf(v, m.end) + 2
      const far = x < a ? a - x : x > b ? x - b : Math.abs(xOf(v, m.at) - x) / 1000
      if (far < near) {
        near = far
        mark = m
      }
    }
    return mark && { mark, x: Math.max(0, Math.min(width, xOf(v, mark.at))), y: place!.top }
  }
  const current = places.flatMap((p) => p.lane.marks).find((m) => isPicked(m, picked))
  const go = (m?: Mark) => {
    if (!m) return
    pick(m)
    bring(stretch, m.at)
  }
  const press = (e: KeyboardEvent) => {
    const at = order.findIndex((m) => isPicked(m, picked))
    if (e.key === 'Enter') {
      if (current) play(current)
    } else if (e.key === 'ArrowLeft') go(order[at < 0 ? 0 : at - 1])
    else if (e.key === 'ArrowRight') go(order[at + 1])
    else if (e.key === 'Home') go(order[0])
    else if (e.key === 'End') go(order.at(-1))
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const rows = places
        .map((p) => p.lane.marks.filter((m) => m.span && shown(m, v)))
        .filter((l) => l.length)
      const now = rows.findIndex((l) => l.some((m) => isPicked(m, picked)))
      const time = current?.at ?? stretch.from
      go(
        rows[now < 0 ? 0 : now + (e.key === 'ArrowUp' ? -1 : 1)]?.reduce((a, b) =>
          Math.abs(b.at - time) < Math.abs(a.at - time) ? b : a,
        ),
      )
    } else return
    e.preventDefault()
  }
  useWheel(area, v, stretch)
  return (
    <div className="ct-lanes" style={{ minHeight: hold }}>
      {groups.map((g) => (
        <Fragment key={g.key}>
          <div className="ct-lead">
            <b>{g.title}</b>
            {g.extra}
          </div>
          {g.lanes.map((lane) => (
            <div key={lane.key} className="ct-lane" style={{ height: lane.height ?? LANE }}>
              <div className="ct-label">{lane.label}</div>
              <div className="ct-track">
                {width > 0 && lane.under}
                {width > 0 && (lane.body ?? <Track lane={lane} v={v} picked={picked} />)}
              </div>
            </div>
          ))}
        </Fragment>
      ))}
      <div className="ct-over" aria-hidden="true">
        {width > 0 && gridLines(v).map((t) => <i key={t} style={{ left: xOf(v, t) }} />)}
        {width > 0 && over}
      </div>
      <div
        ref={area}
        className={'ct-reach' + (tip ? ' is-over' : '')}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.ceil(duration)}
        aria-valuenow={Math.round(current?.at ?? stretch.from)}
        aria-valuetext={current ? say(current) : period(stretch.from, stretch.to)}
        onKeyDown={press}
        onPointerMove={(e) => {
          const hit = find(e)
          if (hit?.mark !== tip?.mark) hint(hit)
        }}
        onPointerLeave={() => hint(undefined)}
        onClick={(e) => {
          const hit = find(e)
          if (hit) pick(hit.mark)
        }}
        onDoubleClick={(e) => {
          const hit = find(e)
          if (hit) play(hit.mark)
        }}
      />
      {tip && (
        <div
          className={'ct-tip' + (tip.x > width / 2 ? ' is-left' : '')}
          style={{ '--x': tip.x + 'px', top: tip.y - 26 } as CSSProperties}
        >
          {say(tip.mark)}
        </div>
      )}
    </div>
  )
}

/** Pinch, or ctrl and the wheel, zooms around the pointer. A sideways wheel moves the open part. */
function useWheel(area: RefObject<HTMLDivElement | null>, v: View, stretch: Stretch) {
  const now = useRef({ v, stretch })
  useLayoutEffect(() => {
    now.current = { v, stretch }
  })
  useLayoutEffect(() => {
    const box = area.current!
    // The open part moves by whole seconds, and small turns add up until they make one.
    let rest = 0
    const turn = (e: WheelEvent) => {
      const { v, stretch } = now.current
      const side = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0
      const zoom = e.ctrlKey || e.metaKey
      if (!zoom && !side) return
      e.preventDefault()
      const span = v.to - v.from
      if (zoom) {
        const share = (e.clientX - box.getBoundingClientRect().left) / v.width
        const wide = span * Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY / 100)))
        const at = v.from + share * span
        stretch.set(at - share * wide, at + (1 - share) * wide)
        return
      }
      rest += (side * span) / v.width
      const whole = Math.trunc(rest)
      rest -= whole
      if (whole) stretch.set(v.from + whole, v.to + whole)
    }
    box.addEventListener('wheel', turn, { passive: false })
    return () => box.removeEventListener('wheel', turn)
  }, [])
}

/** The whole fight in one strip. The frame is the open part and can be moved or stretched. */
export function Strip({
  marks,
  deaths,
  duration,
  stretch,
  width,
  drag,
}: {
  marks: Mark[]
  deaths: LogEvent[]
  duration: number
  stretch: Stretch
  width: number
  /** Told when a drag begins and when it ends. */
  drag: (on: boolean) => void
}) {
  const en = language()
  const held = useRef<{ x: number; from: number; to: number; part: 'from' | 'to' | 'all' }>(undefined)
  const v = { from: 0, to: duration, width }
  const { from, to } = stretch
  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    const a = xOf(v, from),
      b = xOf(v, to)
    // The ends of a narrow frame leave its middle free to move it.
    const inner = Math.min(8, (b - a) / 3)
    let grip = { x: e.clientX, from, to, part: 'all' as 'from' | 'to' | 'all' }
    if (x >= a - 8 && x <= a + inner) grip.part = 'from'
    else if (x >= b - inner && x <= b + 8) grip.part = 'to'
    else if (x < a || x > b) {
      const middle = (x / width) * duration,
        half = (to - from) / 2
      const [lo, hi] = fit(middle - half, middle + half, duration)
      grip = { ...grip, from: lo, to: hi }
      stretch.set(lo, hi)
    }
    held.current = grip
    e.currentTarget.setPointerCapture(e.pointerId)
    drag(true)
  }
  const move = (e: PointerEvent) => {
    const grip = held.current
    if (!grip) return
    const by = ((e.clientX - grip.x) / width) * duration
    const { from, to } = grip
    if (grip.part === 'all') stretch.set(from + by, to + by)
    else if (grip.part === 'from') stretch.set(Math.max(0, Math.min(from + by, to - 5)), to)
    else stretch.set(from, Math.min(duration, Math.max(to + by, from + 5)))
  }
  const release = () => {
    if (held.current) drag(false)
    held.current = undefined
  }
  const press = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowLeft') stretch.set(from - step, to - step)
    else if (e.key === 'ArrowRight') stretch.set(from + step, to + step)
    else if (e.key === 'ArrowUp') stretch.set(from - step, Math.min(duration, to + step))
    else if (e.key === 'ArrowDown') stretch.set(from + step, Math.max(from + step + 5, to - step))
    else if (e.key === 'Home') stretch.set(0, to - from)
    else if (e.key === 'End') stretch.set(duration - (to - from), duration)
    else return
    e.preventDefault()
  }
  return (
    <div
      className="ct-strip"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {width > 0 && (
        <svg width={width} height={LANE} aria-hidden="true">
          {drawLane(marks, v, true).paths.map(([look, d]) => (
            <path key={look} className={'ct-m-' + look} d={d} />
          ))}
        </svg>
      )}
      {deaths.map((e, i) => (
        <i key={i} style={{ left: xOf(v, e.t) }} />
      ))}
      <div
        className="ct-frame"
        role="slider"
        tabIndex={0}
        aria-label={en ? 'Shown part of the fight' : '所选时段'}
        aria-valuemin={0}
        aria-valuemax={Math.ceil(duration)}
        aria-valuenow={Math.round(from)}
        aria-valuetext={clock(from) + (en ? ' to ' : ' 到 ') + clock(to)}
        style={{ left: xOf(v, from), width: xOf(v, to) - xOf(v, from) }}
        onKeyDown={press}
      />
    </div>
  )
}

const wide = new Set<string>(['bar', 'kick', 'lost', 'trail'])
/** A mark as it is drawn in the lanes, for a legend. */
export function Sample({ look }: { look: Look | 'trail' }) {
  const star = look === 'spell' || look === 'fatal'
  const width = star ? 12 : wide.has(look) ? 10 : look === 'given' ? 4 : 3
  const hollow = look === 'over' || look === 'other' || look === 'lost'
  return (
    <svg className="ct-sample" style={{ width }} aria-hidden="true">
      <path
        className={'ct-m-' + (look === 'trail' ? 'cast is-trail' : look)}
        d={
          star
            ? diamond(6, 6.5, 4.9)
            : hollow
              ? box(0.5, 0.5, width - 1, 12)
              : look === 'auto'
                ? box(0, 3, 2, 8)
                : box(0, 0, width, 13, look === 'bar' || look === 'kick' ? 2 : 0)
        }
      />
    </svg>
  )
}
