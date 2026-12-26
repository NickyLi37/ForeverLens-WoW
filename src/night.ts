import { abilityName } from './abilityNames.ts'
import { dayOne, fmt } from './analysis.ts'
import { raidName } from './art.ts'
import { foldPulls, recordOf, suspectedReset } from './attempts.ts'
import { catalog, type CatalogEntry } from './catalog.ts'
import { englishTerm, type Locale } from './locale.ts'
import type { Actor, Fight, Parsed } from './model.ts'
import { deathPacket } from './playerStats.ts'
import { progressOf, progressText, type Progress } from './progress.ts'
import { hasRuling } from './reviewMetrics.ts'
import { visibleFinalHit } from './reviewRules.ts'
import { bossDirectory, type BossRow } from './summary.ts'
import { teamSupplies } from './supplies.ts'
import { traditional } from './traditional.ts'

const pause = 4 * 3600000
const restart = 5 * 60000
export const moment = (local: string) => Date.parse(local + 'Z')
const begin = (f: Fight) => moment(f.started)
const end = (f: Fight) => begin(f) + f.duration * 1000
const byStart = (a: Fight, b: Fight) => a.started.localeCompare(b.started)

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
  seconds: number
}
/** Only raids have a total. In a dungeon nobody has to kill every boss. */
export type NightZone = { zone: string; wins: number; total?: number; bosses: NightBoss[] }
export type NightPart = {
  key: 'boss' | 'trash' | 'rest' | 'missing'
  percent: number
  minutes: number
}
export type NightCause = { spell: string; spellId?: number; count: number }
export type Night = Evening & {
  kills: KillStats
  allPulls: KillStats
  zones: NightZone[]
  wins: number
  total?: number
  minutes: number
  parts: NightPart[]
  deaths: number
  causes: NightCause[]
}

// A raid that starts after midnight still belongs to the evening before. The days of a report
// without names begin at the hour of its first pull instead.
function eveningOf(f: Fight) {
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

/** Local overrides stay independent of file names, log order and character names. */
export const resetKey = (f: Fight) => [recordOf(f).started, f.encounter, f.duration].join('|')

/** All evenings with a boss pull, newest first. */
export function nights(logs: Log[], restored: ReadonlySet<string> = new Set()): Evening[] {
  const groups: { to: number; fights: Fight[] }[] = []
  const { fights: pulls, time } = foldPulls(logs, hasRuling)
  const excluded = new Set(pulls.filter((f) => suspectedReset(f) && !restored.has(resetKey(f))))
  const reached = progressOf(pulls.filter((f) => !excluded.has(f)))
  for (const f of pulls.sort(byStart)) {
    const night = groups.at(-1)
    if (night && begin(f) - night.to <= pause) {
      night.fights.push(f)
      night.to = Math.max(night.to, end(f))
    } else groups.push({ to: end(f), fights: [f] })
  }
  const logged = logs.flatMap((log) => recorded(log, time))
  const evenings = groups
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
  const seen = new Set<string>()
  for (const log of logs) for (const reset of log.emptyResets ?? []) {
    const started = time(log.file, reset.started)
    const key = started + '|' + reset.encounter
    if (seen.has(key)) continue
    seen.add(key)
    const at = moment(started)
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

function bossRow({ boss, state, pulls: fights }: BossRow, reached: Evening['reached']): NightBoss {
  const pulls = fights.map((fight): NightPull => ({ fight, reach: reached.get(fight.id) }))
  const kills = pulls.flatMap((p, i) => (p.fight.result === 'kill' ? i + 1 : []))
  const since = pulls.slice(kills.at(-1))
  let best: NightPull | undefined
  for (const p of since) if (p.reach && p.reach.rest < (best?.reach?.rest ?? Infinity)) best = p
  return {
    boss,
    state: state as NightBoss['state'],
    pulls,
    kills,
    since,
    best,
    seconds: fights.reduce((sum, f) => sum + f.duration, 0),
  }
}

function causesOf(pulls: Fight[]) {
  const byName = new Map<string, NightCause>()
  const byId = new Map<number, NightCause>()
  const seenDeaths = new Map<string, number[]>()
  let deaths = 0
  for (const f of [...pulls].sort(byStart)) {
    const from = begin(f)
    const team = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
    for (let i = 0; i < f.events.length; i++) {
      const e = f.events[i]
      if (e.kind !== 'death' || !team.has(e.dst)) continue
      const ms = from + Math.round((e.loggedAt ?? e.t) * 1000)
      const prior = seenDeaths.get(e.dst)
      if (prior?.some((t) => Math.abs(t - ms) <= 200)) continue
      if (prior) prior.push(ms)
      else seenDeaths.set(e.dst, [ms])
      deaths++
      const hit = visibleFinalHit(deathPacket(f, e, 8, i))
      if (!hit) continue
      const { spell, spellId } = hit
      // The parts of one ability share a name. Clients in two languages share the number.
      let cause = byId.get(spellId || 0) || byName.get(spell)
      if (!cause) byName.set(spell, (cause = { spell, spellId, count: 0 }))
      if (spellId) byId.set(spellId, cause)
      cause.count++
    }
  }
  const causes = [...byName.values()].sort((a, b) => b.count - a.count).slice(0, 5)
  return { deaths, causes }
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
  shared: Shared[]
  members: KillRow[]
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
    shared: [],
  }
  for (const f of chosen) {
    for (const actor of f.actors) {
      if (actor.kind === 'boss') bosses.add(actor.id)
      if (actor.kind !== 'player') continue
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
        const src = actorsById.get(e.src)
        const dst = actorsById.get(e.dst)
        const casterId = src?.owner || e.src
        const row = team.get(casterId)
        const friendlyDst = dst?.kind === 'player' || team.has(dst?.owner || '')
        if (!row || !friendlyDst) continue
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
      if (ms <= priorEnd || ms >= next) {
        const shared = duplicate([ms, e.kind, e.src, e.dst, e.spellId, e.amount, e.periodic, e.crit].join('|'))
        if (shared) {
          shared[metric] += e.amount
          if (e.damage && bosses.has(e.dst)) shared.boss += e.amount
          continue
        }
      }
      totals[metric] += e.amount
      row[metric] += e.amount
      if (e.damage && bosses.has(e.dst)) {
        totals.boss += e.amount
        row.boss += e.amount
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
  totals.members = [...team.values()]
  return totals
}

export function killStats(pulls: Fight[]): KillStats {
  return pullStats(pulls, 'kills')
}

export function nightReport(evening: Evening): Night {
  const { pulls } = evening
  const zones = [...new Set((pulls.length ? pulls : evening.resets).map(raidName))].map((zone): NightZone => {
    const { raid, rows, other, wins } = bossDirectory(zone, pulls)
    const bosses = [...rows, ...other]
      .filter((row) => row.pulls.length)
      .sort((a, b) => byStart(a.pulls[0], b.pulls[0]))
      .map((row) => bossRow(row, evening.reached))
    return { zone, wins, total: raid ? rows.length : undefined, bosses }
  })
  const sum = (key: 'wins' | 'total') => zones.reduce((n, zone) => n + (zone[key] ?? 0), 0)
  return {
    ...evening,
    kills: pullStats(pulls, 'kills'),
    allPulls: pullStats(pulls, 'all'),
    zones,
    wins: sum('wins'),
    total: zones.every((zone) => zone.total) ? sum('total') : undefined,
    ...whereTimeWent(evening),
    ...causesOf(pulls),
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
  return [hours && hours + (en ? 'h' : ' 小时'), rest && rest + (en ? 'm' : ' 分钟')]
    .filter(Boolean)
    .join(' ')
}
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
export const bossLabel = ({ boss, pulls }: NightBoss, en: boolean) =>
  boss ? (en ? boss.nameEn : boss.name) : pulls[0].fight.name.trim()
export const zoneLabel = (zone: string, en: boolean) =>
  en ? (catalog.find((b) => b.zone === zone)?.zoneEn ?? englishTerm(zone)) : zone

/** The evening in a few lines for a chat window or a forum. Never names a player. */
export function nightText(night: Night, locale: Locale, scope: 'kills' | 'all' = 'kills') {
  const en = locale === 'en'
  // Names go through this one by one. The Taiwanese client has its own for bosses and instances.
  const say = (zh: string, english: string) =>
    en ? english : locale === 'zh-TW' ? traditional(zh) : zh
  const [comma, stop, open, close] = en ? [', ', '; ', ' (', ')'] : ['，', '、', '（', '）']
  const pulls = (n: number) => say(n + ' 次', n + (n === 1 ? ' pull' : ' pulls'))
  const and = new Intl.ListFormat('en')

  function bosses(state: NightBoss['state'], zh: string, english: string) {
    const rows = night.zones.flatMap((zone) => zone.bosses).filter((b) => b.state === state)
    const items = rows.map((b) => {
      const notes: string[] = []
      const { kills, best } = b
      const wins = kills.length
      const rest = b.since.length
      if (!wins) notes.push(pulls(rest))
      else if (wins > 1 && wins === b.pulls.length) notes.push(say(wins + ' 次', wins + ' times'))
      else if (wins > 1)
        notes.push(say('第 ' + kills.join('、') + ' 次', 'pulls ' + and.format(kills.map(String))))
      else if (kills[0] > 1) notes.push(say('第 ' + kills[0] + ' 次', 'pull ' + kills[0]))
      if (wins && rest) notes.push(say('之后又开 ' + rest + ' 次', 'then ' + rest + ' more'))
      if (best) notes.push(say(reachText(best.reach!, false), reachText(best.reach!, true)))
      const name = say(bossLabel(b, false), bossLabel(b, true))
      return notes.length ? name + open + notes.join(comma) + close : name
    })
    return items.length ? [say(zh + '：', english + ': ') + items.join(stop)] : []
  }

  const zones = night.zones.map(
    ({ zone, wins, total }) =>
      say(zoneLabel(zone, false), zoneLabel(zone, true)) +
      ' ' +
      (total ? wins + '/' + total : say('击杀 ' + wins, wins + ' killed')),
  )
  const time = night.parts
    .filter((part) => part.percent)
    .map(({ key, percent }) => {
      const [zh, english] = partNames[key]
      return say(zh, english.toLowerCase()) + ' ' + percent + '%'
    })
  const all = scope === 'all'
  const { count, damage, boss, heal, shield, uses, inferred, overlap } = all ? night.allPulls : night.kills
  const totalHeal = heal + shield
  const notes = [
    inferred && say(`含 ${inferred} 场推定`, `${inferred} inferred`),
    overlap && say('重叠事件已去重', 'overlapping events counted once'),
  ].filter(Boolean).join(comma)
  const excluded = night.resets.filter((f) => !night.pulls.includes(f)).length
  const resetNote = [
    excluded && say(`疑似重置 ${excluded} 次`, `${excluded} suspected reset${excluded === 1 ? '' : 's'}`),
    night.emptyResets.length && say(`瞬间重置 ${night.emptyResets.length} 次`,
      `${night.emptyResets.length} instant reset${night.emptyResets.length === 1 ? '' : 's'}`),
  ].filter(Boolean).join(comma)
  const causes = night.causes.map((c) => abilityName(c.spell, c.spellId, locale) + ' ' + c.count)
  return [
    [dayLabel(night.date, locale), ...zones].join(' · '),
    (resetNote ? say('有效开怪 ', '') + pulls(night.pulls.length) +
      open + say('已排除', 'excluded ') + resetNote + close : say('开怪 ', '') + pulls(night.pulls.length)) + comma +
      say(duration(night.minutes, false), duration(night.minutes, true)) +
      (time.length ? open + time.join(comma) + close : ''),
    ...(count ? [say(
      `${all ? '全部首领战' : '击杀场次'} ${count} 场${notes ? open + notes + close : ''} · 伤害 ${fmt(damage)}（首领本体 ${fmt(boss)}）· 有效治疗${shield ? '（含盾）' : ''} ${fmt(totalHeal)} · 消耗品 ${fmt(uses)} 次`,
      `${all ? 'All boss pulls' : 'Kill totals'} (${count}${notes ? comma + notes : ''}) · Damage ${fmt(damage)} (bosses ${fmt(boss)}) · Effective healing${shield ? ' + shields' : ''} ${fmt(totalHeal)} · Consumables ${fmt(uses)}`,
    )] : []),
    ...bosses('kill', '击杀', 'Killed'),
    ...bosses('wipe', '未击杀', 'Not killed'),
    ...bosses('partial', '未结束', 'Incomplete'),
    ...(causes.length ? [say('死因：', 'Causes of death: ') + causes.join(en ? comma : stop)] : []),
  ].join('\n')
}
