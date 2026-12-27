import { raidName } from './art.ts'
import type { Locale } from './locale.ts'
import type { Fight } from './model.ts'
import {
  bossLabel,
  hour,
  moment,
  zoneLabel,
  type Night,
  type NightBoss,
  type NightPull,
  type Span,
} from './night.ts'

/** A stretch of the lane, in pixels. */
export type Piece = { x: number; w: number }
export type LaneAttempt = Piece & {
  pull: NightPull
  row: NightBoss
  /** Counted from one, as in the table. */
  number: number
  /** Which of `tracks` rows it takes. There is more than one when two groups fought at once. */
  track: number
}
/** Pulls of one boss in a row. A face and a name only stand above them where there is room. */
export type LaneRun = Piece & { row: NightBoss; face: boolean; name: string; rule: boolean }
export type Lane = {
  tracks: number
  raids: (Piece & { name: string })[]
  runs: LaneRun[]
  attempts: LaneAttempt[]
  trash: Piece[]
  unlogged: (Piece & { span: Span })[]
  idle?: Piece
  ticks: { x: number; text: string }[]
}

// The narrowest block that shows what became of a pull.
const least = 4
const steps = [1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360]
// A Chinese character is as wide as the type is high. Others take a little more than half of it.
const textWidth = (s: string) => [...s].reduce((n, c) => n + (c > '⺀' ? 11 : 6.4), 0)
const spanOf = (f: Fight): Span => ({
  from: moment(f.started),
  to: moment(f.started) + f.duration * 1000,
})

/** Blocks that keep a pixel between them. In a crowd they move a little and hide nothing. */
export function apart(list: Piece[], width: number): Piece[] {
  const small = Math.max(1, Math.min(least, Math.floor((width + 1) / list.length) - 1))
  let at = 0
  const out = list.map(({ x, w }) => {
    const left = Math.max(x, at)
    const right = Math.max(left + small, x + w)
    at = right + 1
    return { x: left, w: right - left }
  })
  let end = width
  for (const piece of [...out].reverse()) {
    if (piece.x + piece.w <= end) break
    // A long block gives way to its neighbours. The others move back from the end.
    const over = piece.x + piece.w - end
    piece.w = Math.max(small, piece.w - over)
    piece.x = end - piece.w
    end = piece.x - 1
  }
  return out
}

/** Neighbours that belong together, in the order they happened. */
function runsOf<T, K>(list: T[], key: (item: T) => K) {
  const runs: { key: K; items: T[] }[] = []
  for (const item of list) {
    const last = runs.at(-1)
    if (last && last.key === key(item)) last.items.push(item)
    else runs.push({ key: key(item), items: [item] })
  }
  return runs
}
const around = (pieces: Piece[]): Piece => {
  const x = Math.min(...pieces.map((p) => p.x))
  return { x, w: Math.max(...pieces.map((p) => p.x + p.w)) - x }
}

/** Where everything of an evening stands on a lane of this width. */
export function layLane(night: Night, width: number, locale: Locale): Lane {
  const long = Math.max(1, night.to - night.from)
  const place = ({ from, to }: Span): Piece => {
    const [x, end] = [from, to].map((ms) => Math.round(((ms - night.from) / long) * width))
    return { x, w: end - x }
  }

  const ends: number[] = []
  const pulls = night.zones
    .flatMap(({ bosses }) =>
      bosses.flatMap((row) =>
        row.pulls.map((pull, i) => ({ pull, row, number: i + 1, span: spanOf(pull.fight) })),
      ),
    )
    .sort((a, b) => a.span.from - b.span.from)
    .map((attempt) => {
      const free = ends.findIndex((to) => to <= attempt.span.from)
      const track = free < 0 ? ends.length : free
      ends[track] = attempt.span.to
      return { ...attempt, track }
    })
  const attempts = ends.flatMap((_, track) => {
    const own = pulls.filter((p) => p.track === track)
    const blocks = apart(own.map((p) => place(p.span)), width)
    return own.map(({ pull, row, number }, i) => ({ pull, row, number, track, ...blocks[i] }))
  })
  const blockOf = new Map(attempts.map((a) => [a.pull.fight, a]))
  const inOrder = pulls.map((p) => blockOf.get(p.pull.fight)!)

  // What stands above the lane never runs into what stands to the left of it.
  let free = -Infinity
  const runs = runsOf(inOrder, (a) => a.row).flatMap(({ key: row, items }): LaneRun[] => {
    const piece = around(items)
    const text = bossLabel(row, locale)
    const face = piece.w >= 28 && piece.x >= free
    const name = face && piece.w >= textWidth(text) + 46 ? text : ''
    if (face) free = piece.x + (name ? textWidth(text) + 34 : 26)
    return items.length > 1 || face ? [{ ...piece, row, face, name, rule: items.length > 1 }] : []
  })

  const trash = night.trash.map((f) => ({ f, ...place(spanOf(f)) }))
  const fights = [
    ...trash.map(({ f, ...piece }) => ({ f, piece })),
    ...attempts.map(({ pull, x, w }) => ({ f: pull.fight, piece: { x, w } })),
  ].sort((a, b) => a.f.started.localeCompare(b.f.started))
  const raids = runsOf(fights, ({ f }) => raidName(f)).flatMap(({ key, items }) => {
    const piece = around(items.map((i) => i.piece))
    const name = zoneLabel(key, locale)
    return piece.w >= textWidth(name) + 28 ? [{ ...piece, name }] : []
  })

  // Round times, as many as can be read, and none that touches or repeats the first or the last.
  const near = Math.max(64, Math.min(120, width / 8))
  const step = 60000 * (steps.find((m) => (m * 60000 * width) / long >= near) ?? 720)
  const round = Array.from(
    { length: Math.ceil(long / step) + 1 },
    (_, i) => (Math.ceil(night.from / step) + i) * step,
  )
    .map((ms) => ({ x: place({ from: ms, to: ms }).x, text: hour(ms) }))
    .filter(({ x, text }) => x >= 48 && x <= width - 48 && text !== hour(night.to))
  return {
    tracks: ends.length,
    raids,
    runs,
    attempts: inOrder,
    trash: trash.map(({ x, w }) => ({ x, w: Math.max(3, w) })),
    unlogged: night.unlogged.map((span) => ({ ...place(span), span })),
    idle: night.idle && place(night.idle),
    ticks: [{ x: 0, text: hour(night.from) }, ...round, { x: width, text: hour(night.to) }],
  }
}
