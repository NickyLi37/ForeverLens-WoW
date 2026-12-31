import { isAttempt } from './attempts.ts'
import { isReset, readChoices } from './counted.ts'
import type { Fight } from './model.ts'
import { begin, byEvening, end, eveningOf } from './night.ts'
import { encounterOf, kathris, progressText, read, remains } from './progress.ts'

/**
 * A boss pull as it stays when its log is gone: which boss, when, how long and how far. It never
 * says who was there, and it names nothing.
 */
export type Result = {
  encounter: number
  started: string
  duration: number
  result: Fight['result']
  /** The log did not confirm the kill. */
  inferred?: true
  /** By the number of the creature. A kill and a log without health have no lowest value. */
  bosses: { npc: string; low?: number; max: number; down?: true }[]
}

/** What is kept of these fights. Trash and suspected resets are left out. */
export function resultsOf(fights: readonly Fight[]): Result[] {
  const choices = readChoices()
  return fights
    .filter((f) => isAttempt(f) && encounterOf(f) && !isReset(f, choices))
    .map((f) => ({
      encounter: encounterOf(f),
      started: f.started,
      duration: f.duration,
      result: f.result,
      ...(f.inferred && { inferred: true as const }),
      bosses: read(f).map(({ npc, down, low, max }) => ({
        npc,
        ...(low && { low: low.hp }),
        max: low?.max ?? max,
        ...(down && { down: true as const }),
      })),
    }))
}

const lowest = ({ bosses }: Result) =>
  bosses.reduce((sum, b) => sum + (b.low === undefined || !b.max ? 1 : b.low / b.max), 0)
/** What two players write of one pull. */
const isAlike = (a: Result, b: Result) =>
  a.encounter === b.encounter &&
  a.result === b.result &&
  Math.abs(a.duration - b.duration) < 0.5 &&
  Math.abs(lowest(a) - lowest(b)) < 0.005
type Placed = { r: Result; from: number; to: number }
/** Two attempts on one boss never overlap, so two records that do are of one pull. */
const overlap = (a: Placed, b: Placed) =>
  a.r.encounter === b.r.encounter && a.from < b.to && b.from < a.to
const nearby = 12 * 3600000
const halfHour = 1800000
/** How far the clock of another player runs ahead. A player who starts the game again has several
 * logs of one evening as well, and kills in a dungeon are often alike. So the pulls that are
 * alike at one distance have to outvote the others from the time when both logs were written. */
function clockLag(known: Placed[], log: Placed[]) {
  const pairs = log.flatMap((p) =>
    known
      .filter((k) => Math.abs(p.from - k.from) < nearby && isAlike(k.r, p.r))
      .map((k) => ({ p, lag: p.from - k.from, sure: overlap(k, p) })),
  )
  const start = Math.min(...known.map((k) => k.from))
  const stop = Math.max(...known.map((k) => k.to))
  const isZone = (lag: number) => Math.abs(lag - Math.round(lag / halfHour) * halfHour) < 10000
  const [best] = pairs
    .map(({ lag, sure }) => {
      const alike = new Set(pairs.filter((x) => Math.abs(x.lag - lag) < 2000).map((x) => x.p))
      const others = log.filter((p) => !alike.has(p) && p.from - lag < stop && p.to - lag > start)
      // A single pull says it only where another time zone explains the distance.
      const holds = alike.size > 1 ? alike.size * 2 > others.length : isZone(lag) && !others.length
      return { lag, votes: sure ? Infinity : holds ? alike.size : 0 }
    })
    .filter(({ votes }) => votes)
    .sort((a, b) => (a.votes === b.votes ? Math.abs(a.lag) - Math.abs(b.lag) : b.votes - a.votes))
  return best?.lag ?? 0
}
/** Every pull once, by the clock of the first log. */
function distinct(logs: readonly (readonly Result[])[]) {
  const kept: Placed[] = []
  for (const log of logs) {
    const placed = log.map((r) => ({ r, from: begin(r), to: end(r) }))
    const begins = placed.map((p) => p.from)
    const first = Math.min(...begins) - nearby
    const last = Math.max(...begins) + nearby
    // No log holds one boss pull twice, so its pulls are only looked for in the logs before.
    const known = kept.filter((k) => k.from > first && k.from < last)
    const lag = clockLag(known, placed)
    for (const p of placed) {
      const [from, to] = [p.from - lag, p.to - lag]
      const r = { ...p.r, started: new Date(from).toISOString().slice(0, -1) }
      const own = { r, from, to }
      const twin = known.find((k) => overlap(k, own))
      if (!twin) kept.push(own)
      // The record that got further is the more complete one.
      else if (twin.r.result !== 'kill' && (r.result === 'kill' || lowest(r) < lowest(twin.r)))
        Object.assign(twin, own)
    }
  }
  return kept.map(({ r }) => r)
}

export type BossEvening = {
  date: string
  pulls: number
  won?: 'kill' | 'guess'
  /** How much of the bosses' health was gone at best, from 0 to 1. Unknown without health. */
  done?: number
  /** What was left then, for example 「20.2%」 or 「剩 1/3」. */
  left?: string
  /** Whether that is the health of one boss. A council counts who still stands. */
  bar?: boolean
  /** Full health. Of several bosses the ones that every evening knows, together. */
  health?: number
}
/** How far each evening got on one boss, the oldest first. Every log is a list of its own. */
export function eveningsOf(
  logs: readonly (readonly Result[])[],
  encounter: number,
  en: boolean,
): BossEvening[] {
  const nights = byEvening(distinct(logs))
    .map(({ fights }) => ({
      date: eveningOf(fights[0]),
      pulls: fights.filter((x) => x.encounter === encounter),
    }))
    .filter((night) => night.pulls.length)
  const units = (r: Result) =>
    r.bosses.map(({ npc, low, max, down }) => ({
      npc,
      name: npc !== kathris ? '' : en ? 'Kathris' : '卡斯里斯',
      down: !!down,
      ...(low !== undefined && { low: { hp: low, max } }),
    }))
  const every = nights.flatMap((night) => night.pulls)
  const left = new Map(
    remains(every.map((r) => ({ kill: r.result === 'kill', units: units(r) })), encounter)
      .map((p, i) => [every[i], p] as const),
  )
  const full = nights.map(({ pulls }) => {
    const health = new Map<string, number>()
    for (const { npc, max } of pulls.flatMap((r) => r.bosses))
      if (max) health.set(npc, Math.max(max, health.get(npc) ?? 0))
    return health
  })
  const known = full.filter((health) => health.size)
  const shared = [...(known[0]?.keys() ?? [])].filter((npc) => known.every((x) => x.has(npc)))
  return nights.map(({ date, pulls }, i) => {
    const kill = pulls.find((r) => r.result === 'kill' && !r.inferred) ?? pulls.find((r) => r.result === 'kill')
    const best = pulls
      .flatMap((r) => left.get(r) ?? [])
      .reduce<ReturnType<typeof left.get>>((a, b) => (a && a.rest <= b.rest ? a : b), undefined)
    const { who, value } = best ? progressText({ ...best, closest: false }, en) : { who: '', value: '' }
    return {
      date,
      pulls: pulls.length,
      won: kill && (kill.inferred ? 'guess' : 'kill'),
      done: kill ? 1 : best && 1 - best.rest / best.of,
      left: [who, value].filter(Boolean).join(' ') || undefined,
      bar: best && !!best.bar,
      health: shared.reduce((sum, npc) => sum + (full[i].get(npc) ?? 0), 0) || undefined,
    }
  })
}
/** The full health at first and every evening on which it was another one. */
export const healthChanges = (evenings: readonly BossEvening[]) => {
  const known = evenings.filter((e) => e.health)
  const steps = known.filter((e, i) => e.health !== known[i - 1]?.health)
  return steps.length > 1 ? steps : []
}
