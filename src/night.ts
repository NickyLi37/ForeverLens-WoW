import { abilityName } from './abilityNames.ts'
import { clock, dayOne, fmt, roster } from './analysis.ts'
import { raidName } from './art.ts'
import { foldPulls, suspectedReset } from './attempts.ts'
import { catalog, raidZones, type CatalogEntry } from './catalog.ts'
import { isCounted, type Choices } from './counted.ts'
import { rescue, unaided } from './defensives.ts'
import { englishTerm, type Locale } from './locale.ts'
import { shielder, strays, type Actor, type Fight, type LogEvent, type Parsed } from './model.ts'
import { deathPacket } from './playerStats.ts'
import { progressOf, progressText, type Progress } from './progress.ts'
import { downfall, hasRuling } from './reviewMetrics.ts'
import { causeOf, collapse, isSacrifice, visibleFinalHit, type Tally } from './reviewRules.ts'
import { bossDirectory, groupsFor, type BossRow } from './summary.ts'
import { teamSupplies } from './supplies.ts'
import { traditional } from './traditional.ts'

/** Milliseconds without a fight that end an evening. */
export const pause = 4 * 3600000
const restart = 5 * 60000
const breather = 3 * 60000
/** Two members log one instant reset within this time. */
const sameReset = 3000
export const moment = (local: string) => Date.parse(local + 'Z')
/** What tells the time of a fight. A result that was kept has no more. */
type Timed = Pick<Fight, 'started' | 'duration'>
export const begin = (f: Timed) => moment(f.started)
export const end = (f: Timed) => begin(f) + f.duration * 1000
const byStart = (a: Timed, b: Timed) => a.started.localeCompare(b.started)

type Log = Pick<Parsed, 'fights' | 'gaps' | 'recordings' | 'emptyResets'> & { file: string }
type Folded = ReturnType<typeof foldPulls>
export type Span = { from: number; to: number }
const span = (f: Fight): Span => ({ from: begin(f), to: end(f) })

export type Evening = Span & {
  date: string
  pulls: Fight[]
  resets: Fight[]
  emptyResets: NonNullable<Parsed['emptyResets']>
  trash: Fight[]
  /** The stretches that no log covers. */
  unlogged: Span[]
  /** How far every pull got, by fight ID. The other evenings count too, as on every page. */
  reached: Map<string, Progress>
}
export type NightPull = {
  fight: Fight
  /** How far it got. Unknown for a kill and without health samples. */
  reach?: Progress
  deaths: number
  /** The first members that fell within a few seconds, from `time` on. */
  fall?: { size: number; time: number }
  /** What it died to, as in the review. */
  cause?: NightMain
  /** The death that tells this: the first of those, or the first one to that ability. */
  at?: number
}
export type NightBoss = {
  boss?: CatalogEntry
  state: 'kill' | 'wipe' | 'partial'
  pulls: NightPull[]
  /** Which pulls killed it, counted from one. */
  kills: number[]
  /** The pulls after the last kill, or all without one. */
  since: NightPull[]
  /** The one of `since` that got the furthest. */
  best?: NightPull
  /** The one that got the furthest of all that did not kill it. */
  low?: NightPull
  /** The pull whose cause the row tells: that one, or without health samples the longest. */
  told?: NightPull
  /** What most of the failed pulls died to. */
  main?: NightHit
  deaths: number
  seconds: number
}
export type NightHit = { spell: string; spellId?: number; count: number }
/** `count` of `of` deaths came from it. These are the first ones that fell close together, or with
 * a `tally` all before half of the group was down. */
export type NightMain = NightHit & { of: number; tally?: Tally }
/** Only raids have a total. In a dungeon nobody has to kill every boss. There each run is one of
 * these, however often the group went in. */
export type NightZone = {
  zone: string
  wins: number
  total?: number
  bosses: NightBoss[]
  run?: NightRun
}
/** From the first fight of a run to its last. `rest` are the minutes of it without a fight. */
export type NightRun = Span & { minutes: number; rest: number }
/** The creatures of one kind that the group fought. */
export type Foes = { name: string; count: number }
/** `fallen` is when the first member died. */
export type NightPack = { fight: Fight; foes: Foes[]; deaths: number; fallen?: number }
export type NightTrash = {
  count: number
  deaths: number
  /** The three with the most deaths, without those that nobody died in. */
  worst: NightPack[]
  longest: NightPack[]
}
export type NightPart = {
  key: 'boss' | 'trash' | 'rest' | 'missing'
  percent: number
  minutes: number
}
/** Of `count` deaths `late` came when half of the group already lay dead. In `bare` of the others
 * the member had used nothing against it in the last ten seconds and nothing of his own was left. */
type Toll = { count: number; late: number; bare: number }
export type NightCause = NightHit & Toll
/** Everything one group did in one raid or dungeon. Another roster is another group. */
export type NightGroup = Span & { zone: string; pulls: Fight[]; kills: KillStats; all: KillStats }
export type Night = Evening & {
  groups: NightGroup[]
  zones: NightZone[]
  wins: number
  total?: number
  minutes: number
  parts: NightPart[]
  /** The longest time without a fight, from three minutes on. `moved` tells of another raid. */
  idle?: Span & { moved: boolean }
  deaths: Toll
  /** The five commonest last hits. */
  causes: NightCause[]
  /** All other deaths. */
  others: Toll
  packs?: NightTrash
}

// A raid that starts after midnight still belongs to the evening before. The days of a report
// without names begin at the hour of its first pull instead.
export function eveningOf(f: Timed) {
  const day = new Date(begin(f))
  if (f.started < '2020') return f.started.slice(0, 10)
  if (day.getUTCHours() < 6) day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}

/** What is left of a stretch of time without the given ones. */
function without({ from, to }: Span, taken: Span[]) {
  const left: Span[] = []
  let at = from
  for (const next of taken.filter((s) => s.to > s.from).sort((a, b) => a.from - b.from)) {
    if (next.from >= to) break
    if (next.from > at) left.push({ from: at, to: next.from })
    at = Math.max(at, next.to)
  }
  if (at < to) left.push({ from: at, to })
  return left
}
const length = (spans: Span[]) => spans.reduce((sum, { from, to }) => sum + to - from, 0)

/** What a log covers. `time` turns its times into those of the first log. */
function recorded({ file, fights, gaps = [], recordings }: Log, time: Folded['time']): Span[] {
  const at = (local: string) => moment(time(file, local))
  const spans = (list: { from: string; to: string }[]) =>
    list.map(({ from, to }) => ({ from: at(from), to: at(to) }))
  if (recordings) return spans(recordings)
  // A report from version 1.0 only knows its fights and the longer breaks between them.
  const starts = fights.map((f) => at(f.started))
  const ends = fights.map((f, i) => starts[i] + f.duration * 1000)
  return without({ from: Math.min(...starts), to: Math.max(...ends) }, spans(gaps))
}

/** The fights of each evening in their order. A long pause ends an evening. */
export function byEvening<F extends Timed>(all: readonly F[]) {
  const groups: { to: number; fights: F[] }[] = []
  for (const f of [...all].sort(byStart)) {
    const night = groups.at(-1)
    if (night && begin(f) - night.to <= pause) {
      night.fights.push(f)
      night.to = Math.max(night.to, end(f))
    } else groups.push({ to: end(f), fights: [f] })
  }
  return groups
}
/** The fights before this one on its evening. */
export const earlierTonight = (f: Fight, all: Fight[]) =>
  byEvening(all)
    .find(({ fights }) => fights.includes(f))
    ?.fights.filter((x) => x.started < f.started) ?? []

/** A dungeon from entering to leaving it. */
type Run = { copy?: string; fights: Fight[] }
const inRaid = (f: Fight) => raidZones.includes(raidName(f))
const copies = new WeakMap<Fight, { copy?: string }>()
/** The copy of the instance that a fight took place in. The server numbers it, and every creature
 * in it carries that number. A log without names does not. */
function copyOf(f: Fight) {
  const known = copies.get(f)
  if (known) return known.copy
  const found = new Map<string, number>()
  for (const { id, kind } of f.actors) {
    if (kind !== 'enemy' && kind !== 'boss') continue
    const [, map = '0', copy = '0'] = /^(?:Creature|Vehicle)-\d+-\d+-(\d+)-(\d+)-/.exec(id) ?? []
    // Some creatures come along from outside, where the maps are 0 and 1.
    if (!+copy || (f.mapId ? +map !== f.mapId : +map < 2)) continue
    found.set(map + '-' + copy, (found.get(map + '-' + copy) ?? 0) + 1)
  }
  const [copy] = [...found].sort((a, b) => b[1] - a[1])[0] ?? []
  copies.set(f, { copy })
  return copy
}
/** The runs through dungeons in the fights of one evening. The same dungeon a second time is
 * another run. Without its number that shows by a boss who is back after his death. */
function runsOf(fights: Fight[]) {
  const runs: Run[] = []
  const found = new Map<Fight, Run>()
  const place = (f: Fight) => f.mapId || raidName(f)
  for (const f of [...fights].sort(byStart)) {
    if (inRaid(f)) continue
    const copy = copyOf(f)
    const last = runs.at(-1)
    const same = last && !(copy && last.copy) && place(last.fights[0]) === place(f) ? last : undefined
    const back =
      !!f.encounter &&
      !!same?.fights.some((x) => x.result === 'kill' && x.encounter === f.encounter)
    let run = (copy && runs.find((r) => r.copy === copy)) || (back ? undefined : same)
    if (!run) {
      runs.push((run = { fights: [] }))
      // The group left the dungeon in the longest pause since the boss before.
      const list = back ? same!.fights : []
      const pauseAfter = (i: number) => begin(list[i + 1] ?? f) - end(list[i])
      let left = list.map((x) => !!x.encounter).lastIndexOf(true)
      for (let i = left + 1; i < list.length; i++) if (pauseAfter(i) > pauseAfter(left)) left = i
      for (const x of list.splice(left + 1)) {
        run.fights.push(x)
        found.set(x, run)
      }
    }
    run.copy ??= copy
    run.fights.push(f)
    found.set(f, run)
  }
  return found
}

/** One pull at a boss. `number` of `of` is its place on its own evening, or in its own run through
 * a dungeon, as the daily summary counts it. A reset that the summary leaves out has no number. */
export type Attempt = { fight: Fight; evening: number; number?: number; of: number }
/** Every pull at the boss of this fight, on all evenings that are open. */
export function attemptsOf(f: Fight, all: Fight[], choices: Choices): Attempt[] {
  const group = groupsFor(f, all).find((g) => g.includes(f)) ?? [f]
  const evenings = byEvening(all)
  const runs = new Map(inRaid(f) ? [] : evenings.flatMap(({ fights }) => [...runsOf(fights)]))
  const counts = new Map<number | Run, number>()
  const places = group.map((fight) => {
    const evening = evenings.findIndex(({ fights }) => fights.includes(fight))
    const list = runs.get(fight) ?? evening
    const number = (counts.get(list) ?? 0) + 1
    const out = suspectedReset(fight) && !isCounted(fight, choices)
    if (!out) counts.set(list, number)
    return { list, attempt: { fight, evening, number: out ? undefined : number } }
  })
  return places.map(({ list, attempt }) => ({ ...attempt, of: counts.get(list) ?? 0 }))
}
/** The counted pull before (-1) or after (1) this one, on whichever evening. */
export const besideAttempt = (tries: Attempt[], f: Fight, step: -1 | 1) => {
  const at = tries.findIndex((a) => a.fight === f)
  const list = step < 0 ? tries.slice(0, at).reverse() : tries.slice(at + 1)
  return list.find((a) => a.number)?.fight
}

/** The counted pulls at this boss on the evening of this fight, by the numbers they go under. */
export function attemptsTonight(f: Fight, all: Fight[], choices: Choices) {
  const tries = attemptsOf(f, all, choices)
  const { evening } = tries.find((a) => a.fight === f)!
  return tries.filter(
    (a) => a.number && a.evening === evening && a.fight.difficulty === f.difficulty,
  )
}

/** All evenings with a boss pull, newest first. */
export function nights(logs: Log[], choices: Choices = new Map()): Evening[] {
  const { fights: pulls, time } = foldPulls(logs, hasRuling)
  const excluded = new Set(pulls.filter((f) => suspectedReset(f) && !isCounted(f, choices)))
  const reached = progressOf(pulls.filter((f) => !excluded.has(f)))
  const logged = logs.flatMap((log) => recorded(log, time))
  const evenings = byEvening(pulls)
    .map(({ to, fights }) => {
      const from = begin(fights[0])
      const gaps = without({ from, to }, [...logged, ...fights.map(span)])
      return {
        date: eveningOf(fights[0]),
        from,
        to,
        pulls: fights.filter((f) => f.result !== 'pack' && !excluded.has(f)),
        resets: fights.filter(suspectedReset),
        emptyResets: [] as Evening['emptyResets'],
        trash: fights.filter((f) => f.result === 'pack'),
        // Restarting the game takes a few minutes. That is not worth a part of its own.
        unlogged: gaps.filter((gap) => gap.to - gap.from >= restart),
        reached,
      }
    })
    .filter((night) => night.pulls.length || night.resets.length)
    .reverse()
  // A skipped marker may precede the first recorded attempt or follow the
  // last. Attach it to the nearest session without moving the session clock.
  const seen: { at: number; encounter: number; files: string[] }[] = []
  for (const log of logs) for (const reset of log.emptyResets ?? []) {
    const started = time(log.file, reset.started)
    const at = moment(started)
    // The clocks of two members differ a little. One log never holds the same reset twice.
    const known = seen
      .filter((s) => s.encounter === reset.encounter && (s.at === at ||
        (Math.abs(s.at - at) <= sameReset && !s.files.includes(log.file))))
      .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]
    if (known) {
      known.files.push(log.file)
      continue
    }
    seen.push({ at, encounter: reset.encounter, files: [log.file] })
    const gap = (n: Evening) => Math.max(0, n.from - at, at - n.to)
    const nearest = evenings.reduce<Evening | undefined>(
      (best, n) => !best || gap(n) < gap(best) ? n : best, undefined)
    if (nearest && gap(nearest) <= pause) nearest.emptyResets.push({ ...reset, started })
  }
  return evenings
}

/** Whole numbers in proportion to `parts` that add up to `whole`. */
export function apportion(parts: number[], whole: number) {
  const sum = parts.reduce((a, b) => a + b, 0)
  const exact = parts.map((v) => (sum ? (v / sum) * whole : 0))
  const out = exact.map(Math.floor)
  const missing = sum ? whole - out.reduce((a, b) => a + b, 0) : 0
  const order = exact.map((_, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]))
  for (const i of order.slice(0, missing)) out[i]++
  return out
}

// The page shows times of day without their seconds. A length has to agree with them.
const onClock = ({ from, to }: Span) => Math.floor(to / 60000) - Math.floor(from / 60000)

function whereTimeWent(night: Evening) {
  const { from, to, pulls, trash, unlogged } = night
  const idle = length(without(night, [...pulls, ...trash].map(span)))
  const boss = to - from - length(without(night, pulls.map(span)))
  const spent = [boss, to - from - idle - boss, idle - length(unlogged)]
  const percent = apportion([...spent, length(unlogged)], 100)
  const minutes = onClock(night)
  const missing = unlogged.reduce((sum, gap) => sum + onClock(gap), 0)
  const each = [...apportion(spent, minutes - missing), missing]
  const parts = (['boss', 'trash', 'rest', 'missing'] as const).map((key, i) => ({
    key,
    percent: percent[i],
    minutes: each[i],
  }))
  return { minutes, parts }
}

function timeOf({ fights }: Run, { unlogged }: Evening): NightRun {
  const whole = { from: begin(fights[0]), to: Math.max(...fights.map(end)) }
  const free = length(without(whole, [...fights.map(span), ...unlogged]))
  return { ...whole, minutes: onClock(whole), rest: Math.min(onClock(whole), Math.round(free / 60000)) }
}

/** The longest time in which the log ran and nobody fought. The first one wins a tie. */
function longestBreak(night: Evening): Night['idle'] {
  const fights = [...night.pulls, ...night.resets, ...night.trash]
  const free = without(night, [...fights.map(span), ...night.unlogged])
  const idle = free.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a), { from: 0, to: 0 })
  if (idle.to - idle.from < breather) return
  const before = fights.filter((f) => end(f) <= idle.from).sort((a, b) => end(b) - end(a))[0]
  const after = fights.filter((f) => begin(f) >= idle.to).sort(byStart)[0]
  return { ...idle, moved: !!before && !!after && raidName(before) !== raidName(after) }
}

/** The deaths of a pull, the moment its cleanup began, and what the first ones had in common. */
function lossesOf(f: Fight) {
  const r = roster(f, true)
  const packets = f.events.flatMap((e, i) =>
    e.kind === 'death' && r.actors.get(e.dst)?.kind === 'player' ? [deathPacket(f, e, 8, i)] : [],
  )
  const wipe = collapse(f, r, packets)
  const { cluster = [] } = wipe ?? {}
  const found = causeOf(wipe)
  const cause: NightMain | undefined = found && {
    ...ability(found.hits[0]), count: found.count, of: found.of, tally: found.tally,
  }
  const fall = cluster.length ? { size: cluster.length, time: cluster[0].death.t } : undefined
  const at = fall?.time ?? packets.find((d) => found?.hits.includes(d.last!))?.death.t
  return { packets, late: downfall(f, r).late, fall, cause, at }
}
type Losses = Map<Fight, ReturnType<typeof lossesOf>>
const ability = ({ spell, spellId }: LogEvent) => ({ spell, spellId })

/** What more failed pulls died to than to anything else. Once is no pattern. */
function commonest(pulls: Fight[], losses: Losses): NightHit | undefined {
  const wipes = pulls.filter((f) => f.result === 'wipe')
  const found = new Map<number | string, NightHit>()
  for (const f of wipes) {
    const { cause } = losses.get(f)!
    if (!cause) continue
    const known = found.get(cause.spellId || cause.spell)
    if (known) known.count++
    else found.set(cause.spellId || cause.spell, { spell: cause.spell, spellId: cause.spellId, count: 1 })
  }
  const [first, second] = [...found.values()].sort((a, b) => b.count - a.count)
  return first && first.count > (second?.count ?? 0) && (first.count > 1 || wipes.length === 1)
    ? first
    : undefined
}

function bossRow(
  { boss, state, pulls: fights }: BossRow,
  reached: Evening['reached'],
  losses: Losses,
  fallen: Map<Fight, number>,
): NightBoss {
  const pulls = fights.map((fight): NightPull => {
    const { fall, cause, at } = losses.get(fight)!
    return { fight, reach: reached.get(fight.id), deaths: fallen.get(fight) ?? 0, fall, cause, at }
  })
  const kills = pulls.flatMap((p, i) => (p.fight.result === 'kill' ? i + 1 : []))
  const since = pulls.slice(kills.at(-1))
  const furthest = (list: NightPull[]) =>
    list.reduce<NightPull | undefined>(
      (best, p) => (p.reach && p.reach.rest < (best?.reach?.rest ?? Infinity) ? p : best),
      undefined,
    )
  const open = pulls.filter((p) => p.fight.result !== 'kill')
  const low = furthest(open)
  const [longest] = [...open].sort((a, b) => b.fight.duration - a.fight.duration)
  const shown = low ?? longest
  return {
    boss,
    state: state as NightBoss['state'],
    pulls,
    kills,
    since,
    best: furthest(since),
    low,
    told: shown?.fall || shown?.cause ? shown : undefined,
    main: commonest(fights, losses),
    deaths: pulls.reduce((sum, p) => sum + p.deaths, 0),
    seconds: fights.reduce((sum, f) => sum + f.duration, 0),
  }
}

function countDeaths(pulls: Fight[], losses: Losses) {
  const byName = new Map<string, NightCause>()
  const byId = new Map<number, NightCause>()
  const seen = new Map<string, number[]>()
  const fallen = new Map<Fight, number>()
  const deaths: Toll = { count: 0, late: 0, bare: 0 }
  for (const f of [...pulls].sort(byStart)) {
    const { packets, late } = losses.get(f)!
    for (const packet of packets) {
      const { t, loggedAt, dst } = packet.death
      const prior = seen.get(dst) ?? []
      // One log marks the death of a priest at the hit, another at the end of the spirit or twice.
      const marks = [t, loggedAt ?? t].map((s) => begin(f) + Math.round(s * 1000))
      const known = marks.some((ms) => prior.some((at) => Math.abs(at - ms) <= 200))
      seen.set(dst, [...prior, ...marks])
      if (known) continue
      fallen.set(f, (fallen.get(f) ?? 0) + 1)
      // Nobody killed a member who gave up his life, and nothing could have saved him. That death
      // counts in the total only.
      const given = isSacrifice(packet)
      const hit = given ? undefined : visibleFinalHit(packet)
      // The parts of one ability share a name. Clients in two languages share the number.
      let cause = hit && (byId.get(hit.spellId || 0) || byName.get(hit.spell))
      if (hit && !cause) byName.set(hit.spell, (cause = { ...ability(hit), count: 0, late: 0, bare: 0 }))
      if (cause && hit?.spellId) byId.set(hit.spellId, cause)
      const bare = !given && t <= late && unaided(rescue(f, packet.death), dst)
      for (const toll of cause ? [deaths, cause] : [deaths]) {
        toll.count++
        if (t > late) toll.late++
        if (bare) toll.bare++
      }
    }
  }
  const causes = [...byName.values()].sort((a, b) => b.count - a.count).slice(0, 5)
  const rest = (key: keyof Toll) => causes.reduce((n, cause) => n - cause[key], deaths[key])
  const others: Toll = { count: rest('count'), late: rest('late'), bare: rest('bare') }
  return { deaths, causes, others, fallen }
}

/** Whom the group fought, the kind that took the most damage first. Who was only near is left
 * out, as in the name of the fight. Where nobody struck back it is who struck the members. */
function foesOf(f: Fight): Foes[] {
  const names = new Map(
    f.actors.flatMap((a) => (a.kind === 'enemy' || a.kind === 'boss' ? [[a.id, a.name]] : [])),
  )
  const kinds = new Map<string, { ids: Set<string>; damage: number }>()
  const count = (id: string, amount = 0) => {
    const name = amount ? names.get(id) : undefined
    if (!name) return
    const kind = kinds.get(name) ?? { ids: new Set(), damage: 0 }
    kinds.set(name, kind)
    kind.ids.add(id)
    kind.damage += amount
  }
  for (const e of f.events) if (e.damage) count(e.dst, e.amount)
  if (!kinds.size) for (const e of f.events) if (e.taken) count(e.src, e.amount)
  return [...kinds]
    .sort((a, b) => b[1].damage - a[1].damage)
    .map(([name, { ids }]) => ({ name, count: ids.size }))
}
/** How many packs each list of the summary holds. */
const packLines = 3
function packsOf({ trash }: Evening): NightTrash | undefined {
  if (!trash.length) return
  const losses: Losses = new Map(trash.map((f) => [f, lossesOf(f)]))
  const { deaths, fallen } = countDeaths(trash, losses)
  const died = (f: Fight) => fallen.get(f) ?? 0
  const first = (list: Fight[]) =>
    list.slice(0, packLines).map((fight): NightPack => ({
      fight,
      foes: foesOf(fight),
      deaths: died(fight),
      fallen: died(fight) ? losses.get(fight)!.packets[0].death.t : undefined,
    }))
  return {
    count: trash.length,
    deaths: deaths.count,
    worst: first(
      trash.filter(died).sort((a, b) => died(b) - died(a) || b.duration - a.duration),
    ),
    longest: first([...trash].sort((a, b) => b.duration - a.duration)),
  }
}

type Totals = { damage: number; boss: number; heal: number; uses: number }
type Shared = Totals & { shield?: number; first: Fight; second: Fight }
export type PrepCoverage = {
  flask: number
  elixir: number
  food: number
  // A carried-over flask proves nothing about food or elixirs without a snapshot.
  known: Record<'flask' | 'elixir' | 'food', number>
  items: Map<number, number>
}
export type KillRow = Totals & {
  shield: number
  actor: Actor
  fights: number
  items: Map<number, number>
  prep: PrepCoverage
}
export type KillStats = Totals & {
  shield: number
  count: number
  inferred: number
  overlap: boolean
  /** In some of these pulls the enemies with the most health stand for the bosses. */
  guessed: boolean
  /** No boss is known at all. Its damage is unknown then, and not zero. */
  bossless: boolean
  shared: Shared[]
  members: KillRow[]
  /** What pets did whose owner the log never names. */
  strays?: KillRow
  items: Map<number, number>
  prep: PrepCoverage
}
const zeros = (): Totals => ({ damage: 0, boss: 0, heal: 0, uses: 0 })
const emptyPrep = (): PrepCoverage => ({
  flask: 0, elixir: 0, food: 0, known: { flask: 0, elixir: 0, food: 0 }, items: new Map(),
})

/** Aggregate credited stats across either kills only or all counted boss pulls.
 * foldPulls has already chosen one copy per encounter, but two different bosses
 * can be active at the same time (Scholomance). Use the maximum multiplicity of
 * each shared event, preserving genuine identical same-millisecond hits. */
export function pullStats(pulls: Fight[], mode: 'kills' | 'all' = 'kills'): KillStats {
  const chosen = pulls
    .filter((f) => (mode === 'kills' ? f.result === 'kill' : f.result !== 'pack'))
    .sort(byStart)
  const team = new Map<string, KillRow>()
  const bosses = new Set<string>()
  const totals: KillStats = {
    ...zeros(),
    shield: 0,
    members: [],
    items: new Map(),
    prep: emptyPrep(),
    count: chosen.length,
    inferred: chosen.filter((f) => f.inferred).length,
    overlap: false,
    guessed: chosen.some((f) => f.guessed),
    bossless: false,
    shared: [],
  }
  for (const f of chosen) {
    for (const actor of f.actors) {
      if (actor.kind === 'boss') bosses.add(actor.id)
      if (actor.kind !== 'player' && actor.id !== strays) continue
      const row = team.get(actor.id)
      if (row) {
        row.fights++
        if (!row.actor.spec && actor.spec) row.actor = actor
      } else {
        team.set(actor.id, {
          ...zeros(),
          shield: 0,
          actor,
          fights: 1,
          items: new Map(),
          prep: emptyPrep(),
        })
      }
    }
  }
  totals.bossless = !bosses.size
  // Which earlier pull supplied each copy? Tracking the source lets us
  // explain the discount once even when three encounters overlap.
  const seen = new Map<string, Fight[]>()
  const seenUses = new Map<string, { ms: number; fights: Fight[] }[]>()
  const active = new Map<Fight, number>()
  let priorEnd = -Infinity
  for (const [i, f] of chosen.entries()) {
    const from = begin(f)
    const next = chosen[i + 1] ? begin(chosen[i + 1]) : Infinity
    let until = Math.round(end(f))
    const actorsById = new Map(f.actors.map((a) => [a.id, a]))
    const counts = new Map<string, number>()
    const pairs = new Map<Fight, Shared>()
    const pair = (first: Fight) => {
      let row = pairs.get(first)
      if (!row) {
        row = { ...zeros(), first, second: f }
        pairs.set(first, row)
        totals.shared.push(row)
        totals.overlap = true
      }
      return row
    }
    for (const [a, to] of active) {
      if (from < to) pair(a)
      else active.delete(a)
    }
    const duplicate = (key: string) => {
      const count = (counts.get(key) ?? 0) + 1
      counts.set(key, count)
      const prior = seen.get(key)
      if (!prior) seen.set(key, [f])
      else if (count <= prior.length) return pair(prior[count - 1])
      else prior.push(f)
    }
    const duplicateUse = (actorId: string, itemId: number, ms: number) => {
      const bucketKey = actorId + '|' + itemId
      const list = seenUses.get(bucketKey)
      if (list) {
        const match = list.find((entry) => Math.abs(entry.ms - ms) <= 100 &&
          active.has(entry.fights[0]) && !entry.fights.includes(f))
        if (match) {
          const first = match.fights[0]
          match.fights.push(f)
          return pair(first)
        }
        list.push({ ms, fights: [f] })
      } else {
        seenUses.set(bucketKey, [{ ms, fights: [f] }])
      }
    }
    for (const e of f.events) {
      if (!e.amount || e.t < 0 || e.t > f.duration) continue
      if (e.kind === 'absorb') {
        const row = team.get(shielder(actorsById, e))
        if (!row) continue
        const ms = from + Math.round((e.loggedAt ?? e.t) * 1000)
        if (ms > until) until = ms
        if (ms <= priorEnd || ms >= next) {
          const shared = duplicate([ms, 'absorb', e.src, e.dst, e.spellId, e.amount].join('|'))
          if (shared) {
            shared.shield = (shared.shield ?? 0) + e.amount
            continue
          }
        }
        totals.shield += e.amount
        row.shield += e.amount
        continue
      }
      const id = e.damage || e.heal
      if (!id) continue
      const row = team.get(id)
      if (!row) continue
      const ms = from + Math.round((e.loggedAt ?? e.t) * 1000)
      if (ms > until) until = ms
      const metric = e.damage ? 'damage' : 'heal'
      // What a shield of the boss took never reached the boss.
      const body = e.damage && bosses.has(e.dst) ? e.amount - (e.shield ?? 0) : 0
      if (ms <= priorEnd || ms >= next) {
        const shared = duplicate([ms, e.kind, e.src, e.dst, e.spellId, e.amount, e.periodic, e.crit].join('|'))
        if (shared) {
          shared[metric] += e.amount
          shared.boss += body
          continue
        }
      }
      for (const target of [totals, row]) {
        target[metric] += e.amount
        target.boss += body
      }
    }
    for (const { actor, buffs, uses } of teamSupplies(f)) {
      const row = team.get(actor.id)
      if (!row) continue
      if (actor.opening != null || buffs.some((b) => b.status === 'opening')) {
        const kinds = new Set<'flask' | 'elixir' | 'food'>()
        const seenBuff = new Set<number>()
        for (const b of buffs) {
          if (b.status !== 'opening') continue
          if (b.kind !== 'flask' && b.kind !== 'elixir' && b.kind !== 'food') continue
          kinds.add(b.kind)
          if (seenBuff.has(b.id)) continue
          seenBuff.add(b.id)
          row.prep.items.set(b.id, (row.prep.items.get(b.id) ?? 0) + 1)
          totals.prep.items.set(b.id, (totals.prep.items.get(b.id) ?? 0) + 1)
        }
        for (const kind of ['flask', 'elixir', 'food'] as const) {
          for (const prep of [row.prep, totals.prep]) {
            if (actor.opening || kinds.has(kind)) prep.known[kind]++
            if (kinds.has(kind)) prep[kind]++
          }
        }
      }
      for (const use of uses) {
        // Exclude pre-pull buffs, active gear and coverage without an actual use.
        if (use.evidence === 'prep' || use.kind === 'gear' || use.t < 0 || use.t > f.duration) continue
        const ms = from + Math.round(use.t * 1000)
        const shared = duplicateUse(actor.id, use.id, ms)
        if (shared) {
          shared.uses++
          continue
        }
        for (const target of [totals, row]) {
          target.uses++
          target.items.set(use.id, (target.items.get(use.id) ?? 0) + 1)
        }
      }
    }
    priorEnd = Math.max(priorEnd, until)
    active.set(f, until)
  }
  const pets = team.get(strays)
  team.delete(strays)
  if (pets && (pets.damage || pets.heal || pets.shield)) totals.strays = pets
  totals.members = [...team.values()]
  return totals
}

export function killStats(pulls: Fight[]): KillStats {
  return pullStats(pulls, 'kills')
}

/** The figures of two raids, or of two groups in one raid, say nothing when they are added up. */
function groupsOf(pulls: Fight[]): NightGroup[] {
  const groups: { zone: string; members: Set<string>; pulls: Fight[] }[] = []
  for (const f of pulls) {
    const zone = raidName(f)
    const team = f.actors.flatMap((a) => (a.kind === 'player' ? a.id : []))
    const known = (g: (typeof groups)[number]) => team.filter((id) => g.members.has(id)).length
    // People come and go during an evening. More than half of them make it the same group.
    const home = groups
      .filter((g) => g.zone === zone && 2 * known(g) > Math.min(team.length, g.members.size))
      .sort((a, b) => known(b) - known(a))[0]
    if (home) {
      home.pulls.push(f)
      for (const id of team) home.members.add(id)
    } else groups.push({ zone, members: new Set(team), pulls: [f] })
  }
  return groups.map(({ zone, pulls }) => ({
    zone,
    pulls,
    from: begin(pulls[0]),
    to: Math.max(...pulls.map(end)),
    kills: pullStats(pulls, 'kills'),
    all: pullStats(pulls, 'all'),
  }))
}

export function nightReport(evening: Evening): Night {
  const { pulls } = evening
  const losses: Losses = new Map(pulls.map((f) => [f, lossesOf(f)]))
  const { fallen, ...deaths } = countDeaths(pulls, losses)
  const tried = pulls.length ? pulls : evening.resets
  const runs = runsOf([...pulls, ...evening.resets, ...evening.trash])
  const zones = [...new Set(tried.map((f) => runs.get(f) ?? raidName(f)))].map((place): NightZone => {
    const run = typeof place === 'string' ? undefined : place
    const here = run ? pulls.filter((f) => run.fights.includes(f)) : pulls
    // A run can go through two wings of one dungeon. It has the name of the first boss.
    const names = run
      ? [...new Set((here.length ? here : tried.filter((f) => run.fights.includes(f))).map(raidName))]
      : [place as string]
    const books = names.map((name) => bossDirectory(name, here))
    const bosses = books
      .flatMap(({ rows, other }) => [...rows, ...other])
      .filter((row) => row.pulls.length)
      .sort((a, b) => byStart(a.pulls[0], b.pulls[0]))
      .map((row) => bossRow(row, evening.reached, losses, fallen))
    return {
      zone: names[0],
      wins: books.reduce((n, { wins }) => n + wins, 0),
      total: run ? undefined : books[0].rows.length,
      bosses,
      run: run && timeOf(run, evening),
    }
  })
  const sum = (key: 'wins' | 'total') => zones.reduce((n, zone) => n + (zone[key] ?? 0), 0)
  return {
    ...evening,
    groups: groupsOf(pulls),
    zones,
    wins: sum('wins'),
    total: zones.every((zone) => zone.total) ? sum('total') : undefined,
    ...whereTimeWent(evening),
    idle: longestBreak(evening),
    ...deaths,
    packs: packsOf(evening),
  }
}

export function dayLabel(date: string, locale: Locale) {
  const day = new Date(date + 'T00:00Z')
  if (date < '2020') {
    const n = (day.getTime() - dayOne) / 86400000 + 1
    return locale === 'en' ? 'Day ' + n : '第 ' + n + ' 天'
  }
  if (locale === 'en')
    return day.toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
    })
  const week = (locale === 'zh-TW' ? '週' : '周') + '日一二三四五六'[day.getUTCDay()]
  return day.getUTCMonth() + 1 + ' 月 ' + day.getUTCDate() + ' 日 ' + week
}
export function duration(minutes: number, en: boolean) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!minutes) return en ? '<1m' : '<1 分钟'
  if (!hours) return rest + (en ? 'm' : ' 分钟')
  return hours + (en ? 'h' : ' 小时') + (rest ? ' ' + rest + (en ? 'm' : ' 分') : '')
}
/** A break between two fights. Its seconds only matter within the hour. */
export function breakLength({ from, to }: Span, en: boolean) {
  const seconds = Math.round((to - from) / 1000)
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (!rest || minutes >= 60) return duration(minutes, en)
  return minutes + (en ? 'm ' : ' 分 ') + rest + (en ? 's' : ' 秒')
}
/** Hours of wipes on one boss do not fit the minutes and seconds of a single fight. */
export const spent = (seconds: number) =>
  seconds < 3600 ? clock(seconds) : Math.floor(seconds / 3600) + ':' + clock(seconds % 3600)
export const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')
export const hour = (ms: number) => new Date(ms).toISOString().slice(11, 16)
export const hours = ({ from, to }: Span) => hour(from) + '–' + hour(to)
export const partNames = {
  boss: ['首领战', 'Boss fights'],
  trash: ['小怪', 'Trash'],
  rest: ['脱战', 'Out of combat'],
  missing: ['无记录', 'Not logged'],
}
/** The words of the pull picker. The best pull of a row needs no other label. */
export function reachText(p: Progress, en: boolean) {
  const { label, who, value } = progressText({ ...p, closest: false }, en)
  return [en ? label.toLowerCase() : label, who, value].filter(Boolean).join(' ')
}
/** Words that the page does not translate by itself: files, the copied text, and the names inside
 * a longer line. The Taiwanese client has its own names for bosses and instances. */
export const wordsIn = (locale: Locale) => (zh: string, english: string) =>
  locale === 'en' ? english : locale === 'zh-TW' ? traditional(zh) : zh
export function bossLabel({ boss, pulls }: NightBoss, locale: Locale) {
  const name = pulls[0].fight.name.trim()
  return wordsIn(locale)(boss?.name ?? name, boss?.nameEn ?? name)
}
export const zoneLabel = (zone: string, locale: Locale) =>
  wordsIn(locale)(zone, catalog.find((b) => b.zone === zone)?.zoneEn ?? englishTerm(zone))

/** The creatures of a pack in one line: 「黑喉战士 ×2、黑喉巨熊怪」. */
export const foesText = (foes: Foes[], locale: Locale) =>
  foes
    .map(({ name, count }) => wordsIn(locale)(name, englishTerm(name)) + (count > 1 ? ' ×' + count : ''))
    .join(locale === 'en' ? ', ' : '、')
export const foesCount = (foes: Foes[]) => foes.reduce((n, { count }) => n + count, 0)

/** Two groups that were in the same raid on one evening are told apart by their hours. */
export const groupLabel = (group: NightGroup, groups: NightGroup[], locale: Locale) =>
  zoneLabel(group.zone, locale) +
  (groups.some((g) => g !== group && g.zone === group.zone) ? ' ' + hours(group) : '')

export type Scope = 'kills' | 'all'
export type Figure = 'damage' | 'boss' | 'heal' | 'uses'
export const figureOf = (row: Totals & { shield: number }, figure: Figure) =>
  figure === 'heal' ? row.heal + row.shield : row[figure]
/** A figure as the page and the file show it. */
export const figureText = (stats: KillStats, row: KillStats | KillRow, figure: Figure) =>
  figure === 'boss' && stats.bossless ? '—' : fmt(figureOf(row, figure))
/** A figure has one name on the page and in the file. */
export const figureNames = (scope: Scope, { guessed }: KillStats): Record<Figure, string[]> => ({
  damage:
    scope === 'kills' ? ['击杀战总伤害', 'Damage in kills'] : ['全部场次总伤害', 'Damage in all pulls'],
  boss: ['其中对首领本体', 'To bosses only'].map((name) => (guessed ? '≈ ' : '') + name),
  heal: ['有效治疗（含盾）', 'Healing + shields'],
  uses: ['消耗品使用次数', 'Consumables used'],
})
export const prepKinds = ['flask', 'elixir', 'food'] as const
export const prepNames = {
  flask: ['合剂', 'Flask'],
  elixir: ['药剂', 'Elixir'],
  food: ['食物', 'Food'],
}

/** Pets without an owner attend nothing and use nothing. */
export const isMember = ({ actor }: KillRow) => actor.id !== strays
export const straysName = ['未归属宠物', 'Unattributed pets'] as const

/** Members as a table for a file. A pull without a snapshot says nothing about a flask, so the
 * number of pulls that had one stands beside each count, and nobody gets a zero for the others. */
export function memberTable(
  stats: KillStats,
  members: KillRow[],
  name: (id: string) => string,
  scope: Scope,
  locale: Locale,
) {
  const say = wordsIn(locale)
  const figures = figureNames(scope, stats)
  const head = [
    ['成员', 'Member'],
    ['场次', 'Pulls attended'],
    ['总场次', 'Pulls in total'],
    figures.damage,
    figures.boss,
    ['治疗（不含盾）', 'Healing without shields'],
    ['护盾吸收', 'Shields'],
    figures.heal,
    figures.uses,
    ...prepKinds.flatMap((kind) => {
      const [zh, english] = prepNames[kind]
      return [[zh + '场次', english + ': pulls'], [zh + '可查场次', english + ': pulls checked']]
    }),
  ]
  return [
    head.map(([zh, english]) => say(zh, english)),
    ...members.map((m) => [
      name(m.actor.id),
      isMember(m) ? m.fights : '—',
      stats.count,
      m.damage,
      stats.bossless ? '—' : m.boss,
      m.heal,
      m.shield,
      figureOf(m, 'heal'),
      isMember(m) ? m.uses : '—',
      ...prepKinds.flatMap((kind) => [m.prep.known[kind] ? m.prep[kind] : '—', m.prep.known[kind]]),
    ]),
  ]
}

/** The name of that file. Without the names of members nobody can tell from it which evening it
 * was, or at what time. */
export function memberFile(
  night: Night,
  group: NightGroup,
  scope: Scope,
  locale: Locale,
  dated: boolean,
) {
  const say = wordsIn(locale)
  const twins = night.groups.filter((g) => g.zone === group.zone)
  const parts = [
    'ForeverLens',
    say('今日总结', 'Tonight'),
    zoneLabel(group.zone, locale) + (twins.length > 1 ? ' ' + (twins.indexOf(group) + 1) : ''),
    scope === 'kills' ? say('击杀', 'kills') : say('全部场次', 'all pulls'),
    ...(dated ? [night.date] : []),
  ]
  return parts.join('-').replace(/[\\/:*?"<>|]+/g, '') + '.csv'
}

/** The evening in a few lines for a chat window or a forum. Never names a player. */
export function nightText(night: Night, locale: Locale, scope: Scope = 'kills') {
  const en = locale === 'en'
  const say = wordsIn(locale)
  const [comma, stop, open, close] = en ? [', ', '; ', ' (', ')'] : ['，', '、', '（', '）']
  const pulls = (n: number) => say(n + ' 次', plural(n, 'pull'))
  const and = new Intl.ListFormat('en')
  const spell = (hit: NightHit) => abilityName(hit.spell, hit.spellId, locale)
  // Eight digits are hard to take in from a line of chat.
  const short = new Intl.NumberFormat(locale, {
    notation: 'compact',
    ...(en ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 1 }),
  })
  const large = (n: number) => (n < 10000 ? fmt(n) : short.format(n).replace(/[万萬亿億]/, ' $&'))

  function bosses(state: NightBoss['state']) {
    const rows = night.zones.flatMap((zone) => zone.bosses).filter((b) => b.state === state)
    return rows.map((b) => {
      const notes: string[] = []
      const { kills, best, main } = b
      const wins = kills.length
      const rest = b.since.length
      if (!wins) notes.push(pulls(rest))
      else if (wins > 1 && wins === b.pulls.length) notes.push(say(wins + ' 次', wins + ' times'))
      else if (wins > 1)
        notes.push(say('第 ' + kills.join('、') + ' 次', 'pulls ' + and.format(kills.map(String))))
      else if (kills[0] > 1) notes.push(say('第 ' + kills[0] + ' 次', 'pull ' + kills[0]))
      // The kill list often travels on its own, without the totals that explain an absent end.
      const inferred = kills.filter((n) => b.pulls[n - 1].fight.inferred)
      if (inferred.length)
        notes.push(inferred.length === wins
          ? say('推定', 'inferred')
          : say('第 ' + inferred.join('、') + ' 次推定',
            'inferred on ' + (inferred.length === 1 ? 'pull ' : 'pulls ') + and.format(inferred.map(String))))
      if (wins && rest) notes.push(say('之后又开 ' + rest + ' 次', 'then ' + rest + ' more'))
      if (best) notes.push(say(reachText(best.reach!, false), reachText(best.reach!, true)))
      if (!wins && main) {
        const often = main.count > 1
        notes.push(
          say((often ? main.count + ' 次' : '') + '主要死于', 'mainly killed by ') +
            spell(main) +
            (en && often ? ' in ' + pulls(main.count) : ''),
        )
      }
      const name = bossLabel(b, locale)
      return notes.length ? name + open + notes.join(comma) + close : name
    })
  }
  // Two runs through one dungeon kill the same bosses.
  const killed = [...new Set(bosses('kill'))]
  // Each of these is a story of its own, and often the only line that somebody passes on.
  const left = (state: 'wipe' | 'partial', zh: string, english: string) =>
    bosses(state).map((line) => say(zh + '：', english + ': ') + line)

  const zones = night.zones.map(
    ({ zone, wins, total, run }) =>
      zoneLabel(zone, locale) +
      ' ' +
      (total ? wins + '/' + total : say('击杀 ' + wins, wins + ' killed')) +
      // Alone it is as long as the evening, which the next line tells.
      (run && night.zones.length > 1
        ? open + say(duration(run.minutes, false), duration(run.minutes, true)) + close
        : ''),
  )
  const { packs } = night
  const [worst] = packs?.worst ?? []
  const trash = worst && [
    say('小怪阵亡 ' + packs!.deaths + ' 次', 'Trash: ' + plural(packs!.deaths, 'death')),
    packs!.worst.length > 1 && say('最多的一波 ' + worst.deaths + ' 次', worst.deaths + ' in the worst pack'),
  ].filter(Boolean).join(comma) + open + foesText(worst.foes.slice(0, 2), locale) +
    (worst.foes.length > 2
      ? say(' 等 ' + foesCount(worst.foes) + ' 个', ' and ' + foesCount(worst.foes.slice(2)) + ' more')
      : '') + close
  const time = night.parts
    .filter((part) => part.percent)
    .map(({ key, percent }) => {
      const [zh, english] = partNames[key]
      return say(zh, english.toLowerCase()) + ' ' + percent + '%'
    })
  const excluded = night.resets.filter((f) => !night.pulls.includes(f)).length
  const instant = night.emptyResets.length
  const resetNote = [
    excluded && say(`疑似重置 ${excluded} 次`, plural(excluded, 'suspected reset')),
    instant && say(`瞬间重置 ${instant} 次`, plural(instant, 'instant reset')),
  ].filter(Boolean).join(comma)

  const totals = night.groups.flatMap((group) => {
    const stats = group[scope]
    const { count, damage, boss, uses, inferred, overlap, prep } = stats
    if (!count) return []
    const notes = [
      inferred && say(`含 ${inferred} 场推定`, `${inferred} inferred`),
      overlap && say('重叠事件已去重', 'overlapping events counted once'),
    ].filter(Boolean).join(comma)
    const known = prepKinds.filter((kind) => prep.known[kind])
    const share = known.map((kind) => {
      const [zh, english] = prepNames[kind]
      const percent = Math.round((100 * prep[kind]) / prep.known[kind]) + '%'
      return say(zh, english.toLowerCase()) + ' ' + percent
    })
    return [[
      night.groups.length > 1 && groupLabel(group, night.groups, locale),
      say(
        (scope === 'all' ? '全部首领战 ' : '击杀 ') + count + ' 场',
        plural(count, scope === 'all' ? 'boss pull' : 'kill'),
      ) + (notes ? open + notes + close : ''),
      say('伤害 ', 'Damage ') + large(damage) +
        (stats.bossless ? '' : open + say('首领本体 ', 'bosses ') + (stats.guessed ? '≈ ' : '') + large(boss) + close),
      say('有效治疗（含盾）', 'Healing + shields ') + large(figureOf(stats, 'heal')),
      say(`消耗品 ${fmt(uses)} 次`, `Consumables ${fmt(uses)}`),
      share.length > 0 && say('战前', 'Before the pull: ') + share.join(en ? comma : stop),
    ].filter(Boolean).join(' · ')]
  })
  return [
    [dayLabel(night.date, locale), ...zones].join(' · '),
    (resetNote ? say('有效开怪 ', '') + pulls(night.pulls.length) +
      open + say('已排除', 'excluded ') + resetNote + close : say('开怪 ', '') + pulls(night.pulls.length)) + comma +
      say(duration(night.minutes, false), duration(night.minutes, true)) +
      (time.length ? open + time.join(comma) + close : ''),
    ...(killed.length ? [say('击杀：', 'Killed: ') + killed.join(stop)] : []),
    ...left('wipe', '未击杀', 'Not killed'),
    ...left('partial', '未结束', 'Incomplete'),
    ...(trash ? [trash] : []),
    ...(night.causes.length
      ? [
          say('死因（全部场次）：', 'Causes of death (all pulls): ') +
            night.causes.map((c) => spell(c) + ' ' + c.count).join(en ? comma : stop),
        ]
      : []),
    ...totals,
  ].join('\n')
}
