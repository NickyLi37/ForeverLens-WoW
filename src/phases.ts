import type { Actor, Fight } from './model.ts'
import { guideFor, type Phase } from './guidebook.ts'
import { identifyBoss } from './catalog.ts'

/** One stretch of a pull spent in one guide phase. Seconds from the pull. */
export type PhaseSpan = {
  /** Index into the guide's `phases`. */
  index: number
  start: number
  end: number
  /** The start comes from written guides, not from a boundary seen in recorded pulls. */
  approx: boolean
}

const many = (v?: number | number[]) => (v === undefined ? [] : Array.isArray(v) ? v : [v])
const npc = (id: string) => Number(id.split('-')[5]) || 0
// A cast bar, a finished cast and an aura landing all mean the ability has begun.
const begins = new Set(['start', 'cast', 'buff', 'debuff'])
/** Health has to recover this many points past a threshold before it can be crossed again. */
const rearm = 2
/** A health or time change this close before a window is shown as part of that window. */
const fold = 3
/** Seconds. Anything shorter is dropped from the result. */
const shortest = 1

type Firing = { t: number; index: number; cast: boolean }

/**
 * Which guide phase a pull was in, and when. Phase 0 starts at the pull. Health, time and
 * unit triggers move the fight to their phase. A cast trigger does the same once the phase
 * listed before it has happened, so a spell that also opens the fight cannot start a later
 * phase early. A phase with `for` is a window: it covers the phase underneath for that long,
 * and health or time changes during it only show once it ends.
 *
 * Returns nothing when no phase has a trigger, and nothing when a health trigger exists but
 * the log carries no health for the units it watches (advanced logging off, or the boss was
 * not recognised): a guess would be worse than no band.
 */
export function phaseSpans(f: Fight, phases?: Phase[]): PhaseSpan[] {
  if (!phases?.some((p) => p.when) || f.result === 'pack' || !(f.duration > 0)) return []
  const hostile = f.actors.filter((a) => a.kind === 'boss' || a.kind === 'enemy')
  const bosses = hostile.filter((a) => a.kind === 'boss')
  const measured = (units: Actor[]) => units.some((a) => a.samples.some((s) => s.max > 0))
  const byHealth = phases.filter((p) => p.when?.hp !== undefined)
  if (byHealth.length && !measured(byHealth.some((p) => !p.when!.unit) ? bosses : hostile))
    return []

  const firings: Firing[] = []
  phases.forEach((p, index) => {
    const w = p.when
    if (!w) return
    if (w.hp !== undefined) {
      for (const a of w.unit ? hostile.filter((a) => npc(a.id) === w.unit) : bosses) {
        let armed = true
        for (const s of a.samples) {
          if (!(s.max > 0)) continue
          // A boss that falls over instead of dying stays at 1 health: that is `hp: 0`.
          const percent = s.hp <= 1 ? 0 : (s.hp / s.max) * 100
          if (armed && percent <= w.hp) {
            firings.push({ t: s.t, index, cast: false })
            armed = false
          } else if (!armed && percent >= w.hp + rearm) armed = true
        }
      }
    } else if (w.cast !== undefined) {
      const ids = new Set(many(w.cast))
      for (const e of f.events)
        if (e.spellId && ids.has(e.spellId) && !e.stackDown && begins.has(e.kind))
          firings.push({ t: e.t, index, cast: true })
    } else if (w.time !== undefined) {
      const step = w.every! > 0 ? w.every! : Infinity
      for (const first of many(w.time))
        for (let t = first; t < f.duration; t += step) firings.push({ t, index, cast: false })
    } else if (w.unit) {
      const ids = new Set(hostile.filter((a) => npc(a.id) === w.unit).map((a) => a.id))
      let seen = Infinity
      for (const a of hostile)
        if (ids.has(a.id) && a.samples.length) seen = Math.min(seen, a.samples[0].t)
      const event = f.events.find((e) => e.kind !== 'remove' && (ids.has(e.src) || ids.has(e.dst)))
      if (event) seen = Math.min(seen, event.t)
      if (seen < Infinity) firings.push({ t: seen, index, cast: false })
    }
  })
  // At the same instant a health change comes first, so a window that opens with it covers it.
  firings.sort((a, b) => a.t - b.t || +a.cast - +b.cast || a.index - b.index)

  type Mark = { t: number; index: number; approx: boolean; quiet: boolean }
  const marks: Mark[] = [{ t: 0, index: 0, approx: false, quiet: false }]
  const mark = (t: number, index: number, approx: boolean, quiet = false) => {
    const last = marks[marks.length - 1]
    if (t <= last.t && marks.length > 1) marks.pop()
    if (marks[marks.length - 1].index === index) return
    marks.push({ t: Math.max(t, marks[marks.length - 1].t), index, approx, quiet })
  }
  const started = new Set([0])
  let base = 0
  let baseApprox = false
  let window: { index: number; until: number; approx: boolean } | undefined
  let over = false
  const close = (t: number) => {
    if (!window || window.until > t) return
    mark(window.until, base, window.approx || baseApprox)
    window = undefined
  }
  for (const { t, index, cast } of firings) {
    if (t >= f.duration) continue
    close(t)
    if (over) break
    const w = phases[index].when!
    if (cast && index > 0 && !started.has(index - 1)) continue
    const approx = !!w.approx
    if (w.final) {
      if (!window && base === index) continue
      base = index
      baseApprox = approx
      window = undefined
      mark(t, index, approx)
      over = true
    } else if (w.for !== undefined) {
      if (window?.index === index) continue
      const last = marks[marks.length - 1]
      if (last.quiet && t - last.t < fold) marks.pop()
      window = { index, until: t + w.for, approx }
      mark(t, index, approx)
    } else if (cast) {
      if (!window && base === index) continue
      base = index
      baseApprox = approx
      window = undefined
      mark(t, index, approx)
    } else {
      if (base === index) continue
      base = index
      baseApprox = approx
      if (!window) mark(t, index, approx, true)
    }
    started.add(index)
  }
  close(f.duration)

  const spans: PhaseSpan[] = []
  let from: number | undefined
  marks.forEach((m, i) => {
    const end = Math.min(f.duration, marks[i + 1]?.t ?? f.duration)
    const last = spans[spans.length - 1]
    // Under a second is not a phase anyone saw, for example a cast bar cut off by the kill.
    // The phase before it runs on.
    if (end - m.t < shortest) {
      if (last) last.end = end
      else from ??= m.t
      return
    }
    if (last?.index === m.index) last.end = end
    else spans.push({ index: m.index, start: from ?? m.t, end, approx: m.approx })
    from = undefined
  })
  return spans
}

/** The guide phases of this pull's encounter with their spans, when any can be worked out. */
export function fightPhases(f: Fight): { phases: Phase[]; spans: PhaseSpan[] } | undefined {
  if (f.result === 'pack') return
  const phases = guideFor(identifyBoss(f)?.encounter ?? f.encounter)?.phases
  const spans = phaseSpans(f, phases)
  return phases && spans.length ? { phases, spans } : undefined
}

/** A guide writes "天黑 75/50/25%" for a phase that comes three times. One of the three is just 天黑. */
const short = (name: string) =>
  name
    .replace(/^(?:\d+%?\s*\/\s*)+\d+%[:：]?\s*/, '')
    .replace(/\s*(?:\d+%?\s*\/\s*)+\d+%$/, '')

/** One stretch of a pull that a page can be limited to. Seconds from the pull, both ends included. */
export type PhaseRange = { name: [string, string]; from: number; to: number; approx: boolean }

/**
 * The phases of a pull in the order they came, for the buttons beside a time range. A phase that
 * came back is numbered. A stretch ends a millisecond before the next one starts, so nothing
 * counts twice. Nothing when the pull never left its first phase: that is the whole fight.
 */
export function phaseRanges(f: Fight): PhaseRange[] {
  const stages = fightPhases(f)
  if (!stages || stages.spans.length < 2) return []
  const { phases, spans } = stages
  const seen = new Map<number, number>()
  return spans.map(({ index, start, end, approx }, i) => {
    const turn = (seen.get(index) ?? 0) + 1
    seen.set(index, turn)
    const number = spans.some((s, j) => j !== i && s.index === index) ? ' ' + turn : ''
    const [zh, en] = phases[index].name
    return {
      name: [short(zh) + number, short(en) + number],
      from: start,
      to: i === spans.length - 1 ? end : Math.round(end * 1000 - 1) / 1000,
      approx,
    }
  })
}
