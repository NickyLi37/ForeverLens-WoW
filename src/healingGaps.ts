import { deadTimes, isCast, landed, landing, type CastSpan, type FightCasts } from './castTimeline.ts'
import type { Actor, Fight, LogEvent } from './model.ts'
import { deathPacket } from './playerStats.ts'
import { deathTimeline } from './scene.ts'

export type HealthPoint = { t: number; pct: number }
export type PatientCare = {
  actor: Actor
  /** Percent of the maximum. Zero is a killing blow, not a health to be healed from. */
  health: HealthPoint[]
  hits: LogEvent[]
  /** Every heal and absorb that reached the member, whoever it came from. */
  heals: LogEvent[]
  /** When a teammate's cast healed or shielded the member, in order. */
  helps: number[]
  deaths: LogEvent[]
  dead: [number, number][]
}
export type Healer = {
  actor: Actor
  casts: CastSpan[]
  /** Heals that were begun and never landed. */
  lost: CastSpan[]
  total: number
  dead: [number, number][]
}
export type Care = {
  f: Fight
  patients: Map<string, PatientCare>
  /** Whoever healed others with at least a tenth of the casts of the strongest healer, by class.
   * An order by healing would rank them, and change from one fight to the next. */
  healers: Healer[]
  source: FightCasts['source']
  /** False if the log was written without advanced logging. */
  health: boolean
}

const owner = (actors: Map<string, Actor>, id: string) => {
  const a = actors.get(id)
  return a?.kind === 'player' ? a.id : (a?.owner ?? '')
}

/** Read everything the rule needs once. A choice of line or time only walks over it. */
export function readCare(f: Fight, { units, source }: FightCasts): Care {
  const patients = new Map<string, PatientCare>()
  const timeline = deathTimeline(f)
  for (const actor of f.actors) {
    if (actor.kind !== 'player') continue
    patients.set(actor.id, {
      actor,
      health: actor.samples
        .filter((s) => s.max > 0 && s.t >= 0 && s.t <= f.duration)
        .map((s) => ({ t: s.t, pct: Math.min(100, (100 * s.hp) / s.max) })),
      hits: [],
      heals: [],
      helps: [],
      deaths: [],
      dead: deadTimes(f, actor.id, timeline).dead,
    })
  }
  // A spell heals if it ever did in this fight. A shield that nothing hit still says what it held.
  const mending = new Set<string>()
  for (const e of f.events) {
    const member = patients.get(e.dst)
    if (e.kind === 'death') member?.deaths.push(e)
    else if (e.kind === 'damage') {
      if (e.amount || e.extra === '即死') member?.hits.push(e)
    } else if (e.kind === 'heal' || e.kind === 'absorb') {
      if (!e.amount && !e.excess) continue
      member?.heals.push(e)
      if (patients.has(e.src)) mending.add(e.spell)
    } else if (e.kind === 'remove' && e.left && patients.has(e.src)) mending.add(e.spell)
  }
  const healers: Healer[] = []
  for (const [id, patient] of patients) {
    const heals = (units.get(id) ?? []).filter((s) => isCast(s) && mending.has(s.spell))
    const casts = heals.filter(landed)
    let total = 0
    for (const cast of casts) {
      for (const who of cast.targets ?? [cast.dst])
        if (who !== id) patients.get(who)?.helps.push(landing(cast))
      for (const e of cast.effects) {
        if (e.kind === 'damage' || e.dst === id || !patients.has(e.dst)) continue
        total += e.amount ?? 0
        // The healer of a channel is at work until its last tick.
        if (cast.status === 'channel') patients.get(e.dst)!.helps.push(e.t)
      }
    }
    if (total)
      healers.push({
        actor: patient.actor,
        casts,
        lost: heals.filter((s) => !landed(s)),
        total,
        dead: patient.dead,
      })
  }
  for (const member of patients.values()) member.helps.sort((a, b) => a - b)
  const most = Math.max(...healers.map((h) => h.total))
  return {
    f,
    patients,
    healers: healers
      .filter((h) => h.total >= most * 0.1)
      .sort((a, b) => (a.actor.spec ?? 0) - (b.actor.spec ?? 0)),
    source,
    health: [...patients.values()].some((p) => p.health.length > 0),
  }
}

export type HealingGap = {
  who: string
  from: number
  to: number
  seconds: number
  end: 'death' | 'help' | 'recovered' | 'over'
  /** Lowest and highest health in between, without the killing blow. */
  low?: number
  high?: number
  taken: number
  hits: number
  /** What reached the member meanwhile. None of it is a teammate's cast, so none of it ends a gap. */
  self: number
  ticks: number
  procs: number
  absorbed: number
  /** Other healers alive at the start and at the end, and who fell in between. */
  healers: [number, number]
  lost: LogEvent[]
}
export type GapRule = { line: number; min: number }
/** The lowest health somebody was brought back from, and how long the next heal took. */
export type LowPoint = { who: string; t: number; pct: number; healed?: number }

const isDead = (dead: [number, number][], t: number) => dead.some(([a, b]) => a <= t && t < b)
export const healersAlive = (care: Care, who: string, t: number) =>
  care.healers.filter((h) => h.actor.id !== who && !isDead(h.dead, t)).length

function lives(p: PatientCare, duration: number) {
  const list: { from: number; to: number; died: boolean }[] = []
  let from = 0
  for (const [a, b] of p.dead) {
    if (a > from) list.push({ from, to: a, died: true })
    from = b
  }
  if (from < duration) list.push({ from, to: duration, died: false })
  return list
}

/**
 * Times in which a member stayed under the line and no teammate cast a heal or a shield on them.
 * The clock starts at the drop, and again at a cast that did not bring them back over the line.
 */
export function healingGaps(care: Care, { line, min }: GapRule) {
  const gaps: HealingGap[] = []
  let lowest: LowPoint | undefined
  for (const [who, p] of care.patients) {
    if (!care.health) {
      gaps.push(...damageRuns(care, p, min))
      continue
    }
    let i = 0,
      j = 0
    for (const { from, to, died } of lives(p, care.f.duration)) {
      let pct: number | undefined
      let open: HealthPoint | undefined
      let seen: number[] = []
      let bottom: HealthPoint | undefined
      const close = (t: number, end: HealingGap['end']) => {
        if (open && t - open.t > min) {
          if (!seen.length) seen.push(open.pct)
          const [low, high] = [Math.min(...seen), Math.max(...seen)]
          gaps.push(measure(care, p, { from: open.t, to: t, end, low, high }))
        }
        open = undefined
        seen = []
      }
      const saved = (healed?: number) => {
        // The page rounds it, so of two that read the same the first one counts.
        const less = bottom && (lowest ? Math.round(bottom.pct) - Math.round(lowest.pct) : -1)
        if (less != null && (less < 0 || (!less && bottom!.t < lowest!.t)))
          lowest = { who, ...bottom!, ...(healed == null ? {} : { healed: healed - bottom!.t }) }
        bottom = undefined
      }
      while (i < p.health.length && p.health[i].t < from) i++
      while (j < p.helps.length && p.helps[j] < from) j++
      for (;;) {
        const next = p.health[i],
          help = p.helps[j]
        if (help != null && help <= to && (!next || help <= next.t)) {
          j++
          close(help, 'help')
          saved(help)
          if (pct != null && pct < line) open = { t: help, pct }
        } else if (next && next.t <= to) {
          i++
          if (!next.pct) continue
          pct = next.pct
          if (!bottom || pct < bottom.pct) bottom = next
          if (pct < line) {
            open ??= next
            seen.push(pct)
          } else {
            close(next.t, 'recovered')
            saved()
          }
        } else break
      }
      close(to, died ? 'death' : 'over')
      if (!died) saved()
    }
  }
  return {
    lowest,
    gaps: gaps.sort((a, b) =>
      care.health
        ? Number(b.end === 'death') - Number(a.end === 'death') || b.seconds - a.seconds
        : b.taken - a.taken,
    ),
  }
}

/** Without health: hits in a row between two casts of teammates. */
function damageRuns(care: Care, p: PatientCare, min: number) {
  const gaps: HealingGap[] = []
  for (const { from, to, died } of lives(p, care.f.duration)) {
    const stops = [...p.helps.filter((t) => t > from && t < to), to]
    let start: number | undefined
    for (const stop of stops) {
      const hits = p.hits.filter((e) => e.t > (start ?? from - 1) && e.t <= stop)
      const runs: LogEvent[][] = []
      // Six seconds without a hit are a pause in which nobody needs a heal.
      for (const e of hits)
        if (runs.length && e.t - runs.at(-1)!.at(-1)!.t <= 6) runs.at(-1)!.push(e)
        else runs.push([e])
      for (const run of runs) {
        if (run.length < 2) continue
        const near = start != null && run[0].t - start <= min
        const until = (stop !== to || died) && stop - run.at(-1)!.t <= min
        const a = near ? start! : run[0].t,
          b = until ? stop : run.at(-1)!.t
        const end = !until ? 'over' : stop !== to ? 'help' : 'death'
        if (b - a > min) gaps.push(measure(care, p, { from: a, to: b, end }))
      }
      start = stop
    }
  }
  return gaps
}

function measure(
  care: Care,
  p: PatientCare,
  gap: Pick<HealingGap, 'from' | 'to' | 'end' | 'low' | 'high'>,
): HealingGap {
  const { from, to, end } = gap
  const who = p.actor.id
  const actors = new Map(care.f.actors.map((a) => [a.id, a]))
  const hits = p.hits.filter((e) => e.t >= from && e.t <= to + (end === 'death' ? 0.2 : 0))
  const sum = { self: 0, ticks: 0, procs: 0, absorbed: 0 }
  for (const e of p.heals) {
    if (e.t <= from || e.t >= to) continue
    if (owner(actors, e.src) === who) sum.self += e.amount ?? 0
    else if (e.kind === 'absorb') sum.absorbed += e.amount ?? 0
    else if (e.periodic) sum.ticks++
    else if (!care.source.has(e)) sum.procs++
  }
  return {
    who,
    ...gap,
    seconds: to - from,
    taken: hits.reduce((n, e) => n + (e.amount ?? 0), 0),
    hits: hits.length,
    ...sum,
    healers: [healersAlive(care, who, from), healersAlive(care, who, to)],
    lost: care.healers
      .filter((h) => h.actor.id !== who)
      .flatMap((h) => care.patients.get(h.actor.id)!.deaths.filter((e) => e.t > from && e.t <= to))
      .sort((a, b) => a.t - b.t),
  }
}

export type DeathRow = {
  event: LogEvent
  who: string
  /** Health three seconds before. */
  before?: number
  /** Seconds since a teammate's cast last reached the member in this life. */
  help?: number
  /** Other healers who could still act. */
  healers: number
  /** What killed them, with everything that hit in the three seconds before. */
  blow?: LogEvent
  gap?: HealingGap
  /** Health right before the blow, if this blow alone took the member down from above the line. */
  oneHit?: number
}

/** The deaths of the fight in order, with the facts that tell a burst from a member left unhealed. */
export function deathRows(care: Care, { line }: GapRule, gaps: HealingGap[]): DeathRow[] {
  const rows: DeathRow[] = []
  for (const [who, p] of care.patients)
    for (const event of p.deaths) {
      const { t } = event
      const born = p.dead.filter(([, b]) => b <= t).at(-1)?.[1] ?? 0
      const health = p.health.filter((s) => s.t >= born && s.t <= t)
      const helped = p.helps.filter((x) => x >= born && x <= t).at(-1)
      const blow = deathPacket(care.f, event, 3).last
      const gap = gaps.find((g) => g.end === 'death' && g.who === who && Math.abs(g.to - t) < 0.2)
      const last = blow && health.filter((s) => s.t < blow.t).at(-1)
      const alone = last && p.hits.filter((e) => e.t > last.t && e.t <= t).length === 1
      rows.push({
        event,
        who,
        before: health.filter((s) => s.t <= t - 3).at(-1)?.pct ?? health[0]?.pct,
        ...(helped == null ? {} : { help: t - helped }),
        healers: healersAlive(care, who, t),
        ...(blow ? { blow } : {}),
        ...(gap ? { gap } : {}),
        ...(!gap && alone && last.pct >= line ? { oneHit: last.pct } : {}),
      })
    }
  return rows.sort((a, b) => a.event.t - b.event.t)
}

/** Heals and shields that a healer landed in a part of the fight, whoever they were for. */
export const castsDuring = (h: Healer, from: number, to: number) =>
  h.casts.filter((s) => (s.status === 'channel' ? s.end : landing(s)) > from && landing(s) <= to)
