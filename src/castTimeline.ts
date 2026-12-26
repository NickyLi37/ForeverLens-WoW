import type { Actor, Fight, LogEvent } from './model.ts'
import { manaEvents } from './mana.ts'

export type CastStatus = 'cast' | 'instant' | 'failed' | 'interrupted' | 'summon' | 'mana'

export type CastSpan = {
  id: number
  src: string
  dst: string
  spell: string
  spellId?: number
  start: number
  end: number
  castTime: number
  status: CastStatus
  reason?: string
  interrupter?: string
  amount?: number
  excess?: number
  crit?: boolean
  hits?: number
  targets?: string[]
}

export type IdleGap = {
  from: number
  to: number
  duration: number
}

export type SpellSummary = {
  key: string
  spell: string
  spellId?: number
  count: number
  failed: number
  interrupted: number
  amount: number
  excess: number
}

export type ActorCastTimeline = {
  actorId: string
  spans: CastSpan[]
  idleGaps: IdleGap[]
  deaths: number[]
  deadSpans: [number, number][]
  aliveSeconds: number
  castingSeconds: number
  activePercent: number
  longestIdle: number
  counts: Record<CastStatus, number>
  spells: SpellSummary[]
}

export type HealingGap = {
  from: number
  to: number
  duration: number
  damageTaken: number
  lowestPct?: number
  endedInDeath: boolean
  hotsCount: number
}

export type HealerLane = {
  actor: Actor
  spans: (CastSpan & { onTarget: boolean })[]
  totalOnTarget: number
  overhealOnTarget: number
  castsOnTarget: number
  deadSpans: [number, number][]
}

export type TargetHealingAnalysis = {
  targetId: string
  hpTrace: { t: number; hp: number; max: number; pct: number }[]
  deaths: number[]
  deadSpans: [number, number][]
  incomingHits: LogEvent[]
  incomingHeals: LogEvent[]
  gaps: HealingGap[]
  lanes: HealerLane[]
}

const sameSpell = (a: { spellId?: number; spell: string }, b: { spellId?: number; spell: string }) =>
  a.spellId && b.spellId ? a.spellId === b.spellId : a.spell === b.spell

function deadIntervals(f: Fight, actorId: string): { deaths: number[]; spans: [number, number][] } {
  const deaths: number[] = []
  const spans: [number, number][] = []
  const samples = f.actors.find((a) => a.id === actorId)?.samples ?? []
  let diedAt: number | undefined
  let aliveAt = Infinity
  for (const e of f.events) {
    if (e.dst !== actorId) continue
    if (diedAt != null && aliveAt <= e.t) {
      spans.push([diedAt, aliveAt])
      diedAt = undefined
    }
    if (e.kind === 'death') {
      deaths.push(e.t)
      if (diedAt == null) {
        diedAt = e.t
        // A self-resurrection can lack SPELL_RESURRECT. A priest in spirit
        // form can still have health until the delayed UNIT_DIED arrives.
        const after = Math.max(e.t, e.loggedAt ?? e.t)
        aliveAt = samples.find((s) => s.t > after && s.hp > 0)?.t ?? Infinity
      }
    } else if (e.kind === 'resurrect' && diedAt != null) {
      spans.push([diedAt, e.t])
      diedAt = undefined
    }
  }
  if (diedAt != null) spans.push([diedAt, Math.min(f.duration, aliveAt)])
  return { deaths, spans }
}

function overlapLength(a0: number, a1: number, intervals: [number, number][]) {
  let sum = 0
  for (const [b0, b1] of intervals) {
    const lo = Math.max(a0, b0)
    const hi = Math.min(a1, b1)
    if (hi > lo) sum += hi - lo
  }
  return sum
}

/** Build a paired cast timeline for one player or boss, backfilling missing
 * SPELL_CAST_START targets from the matching CAST_SUCCESS and landed effects. */
export function buildCastTimeline(
  f: Fight,
  actorId: string,
  options: { includeMana?: boolean; idleThreshold?: number } = {},
): ActorCastTimeline {
  const { includeMana = true, idleThreshold = 2.5 } = options
  const spans: CastSpan[] = []
  let nextId = 1
  let pending:
    | { start: number; spell: string; spellId?: number; dst: string }
    | undefined

  const { deaths, spans: deadSpans } = deadIntervals(f, actorId)

  const closePending = (end: number, status: CastStatus, reason?: string, interrupter?: string) => {
    if (!pending) return
    const castTime = Math.max(0, +(end - pending.start).toFixed(3))
    spans.push({
      id: nextId++,
      src: actorId,
      dst: pending.dst,
      spell: pending.spell,
      spellId: pending.spellId,
      start: pending.start,
      end,
      castTime,
      status,
      ...(reason ? { reason } : {}),
      ...(interrupter ? { interrupter } : {}),
    })
    pending = undefined
  }

  for (const e of f.events) {
    if (e.kind === 'start' && e.src === actorId) {
      if (pending) {
        if (e.t - pending.start <= 10) closePending(e.t, 'failed', '切换施法')
        else pending = undefined
      }
      pending = { start: e.t, spell: e.spell, spellId: e.spellId, dst: e.dst }
      continue
    }
    if (e.kind === 'cast' && e.src === actorId) {
      if (pending && sameSpell(pending, e) && e.t - pending.start <= 12) {
        const dst = e.dst || pending.dst
        const start = pending.start
        pending = undefined
        spans.push({
          id: nextId++,
          src: actorId,
          dst,
          spell: e.spell,
          spellId: e.spellId ?? undefined,
          start,
          end: e.t,
          castTime: Math.max(0, +(e.t - start).toFixed(3)),
          status: 'cast',
        })
      } else {
        // An instant cast (e.g., off-GCD) should not discard an unrelated long cast,
        // but if the prior cast has gone stale (>12s), clear it.
        if (pending && e.t - pending.start > 12) pending = undefined
        spans.push({
          id: nextId++,
          src: actorId,
          dst: e.dst,
          spell: e.spell,
          spellId: e.spellId,
          start: e.t,
          end: e.t,
          castTime: 0,
          status: 'instant',
        })
      }
      continue
    }
    if (e.kind === 'failed' && e.src === actorId) {
      if (pending && sameSpell(pending, e) && e.t - pending.start <= 15) {
        closePending(e.t, 'failed', e.extra || '施法取消')
      }
      continue
    }
    if (e.kind === 'interrupt' && e.dst === actorId) {
      if (
        pending &&
        e.t - pending.start <= 15 &&
        (!e.extraId || !pending.spellId || e.extraId === pending.spellId)
      ) {
        closePending(e.t, 'interrupted', e.spell, e.src)
      } else if (e.extra) {
        spans.push({
          id: nextId++,
          src: actorId,
          dst: '',
          spell: e.extra,
          spellId: e.extraId,
          start: e.t,
          end: e.t,
          castTime: 0,
          status: 'interrupted',
          reason: e.spell,
          interrupter: e.src,
        })
      }
      continue
    }
    if (e.kind === 'summon' && e.src === actorId) {
      spans.push({
        id: nextId++,
        src: actorId,
        dst: e.dst,
        spell: e.spell,
        spellId: e.spellId,
        start: e.t,
        end: e.t,
        castTime: 0,
        status: 'summon',
      })
      continue
    }
    if (e.kind === 'death' && e.dst === actorId && pending && e.t - pending.start <= 8) {
      closePending(e.t, 'failed', '阵亡中断')
    }
  }
  if (pending && f.duration - pending.start <= 6) {
    closePending(f.duration, 'failed', '战斗结束')
  }

  // Backfill target, effective amount, overheal/overkill, and crit from landed outcomes.
  const castSpans = spans.filter((s) => s.status === 'cast' || s.status === 'instant')
  for (const e of f.events) {
    if (e.src !== actorId || e.periodic) continue
    if (
      e.kind !== 'heal' &&
      e.kind !== 'damage' &&
      e.kind !== 'absorb' &&
      e.kind !== 'dispel' &&
      e.kind !== 'buff' &&
      e.kind !== 'debuff'
    )
      continue
    const windowAfter = e.kind === 'damage' ? 2.5 : 0.65
    let best: CastSpan | undefined
    let bestDist = Infinity
    for (let i = castSpans.length - 1; i >= 0; i--) {
      const s = castSpans[i]
      if (s.end > e.t + 0.05) continue
      if (e.t - s.end > windowAfter) break
      if (!sameSpell(s, e)) continue
      const dist = Math.abs(e.t - s.end)
      if (dist < bestDist) {
        best = s
        bestDist = dist
      }
    }
    if (!best) continue
    if (e.dst) {
      if (!best.dst) best.dst = e.dst
      if (!best.targets) best.targets = [best.dst]
      if (!best.targets.includes(e.dst)) best.targets.push(e.dst)
    }
    if (e.kind === 'heal' || e.kind === 'damage' || e.kind === 'absorb') {
      best.amount = (best.amount ?? 0) + (e.amount ?? 0)
      if (e.excess) best.excess = (best.excess ?? 0) + e.excess
      if (e.crit) best.crit = true
      best.hits = (best.hits ?? 0) + 1
    }
  }

  // Resource events are separate from casts. A rune's self-damage and mana
  // gain share the spell ID and timestamp but must never be added together.
  if (includeMana && f.mana?.length) {
    for (const m of manaEvents(f, actorId)) {
      if (m.periodic) continue
      spans.push({
        id: nextId++,
        src: m.src || actorId,
        dst: actorId,
        spell: m.spell,
        spellId: m.spellId,
        start: m.t,
        end: m.t,
        castTime: 0,
        status: 'mana',
        amount: m.amount,
        ...(m.waste ? { excess: m.waste } : {}),
      })
    }
  }

  spans.sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id)

  // Compute alive time, active casting coverage (ABC%), and idle gaps.
  const deadTime = deadSpans.reduce((n, [a, b]) => n + Math.max(0, b - a), 0)
  const aliveSeconds = Math.max(0, f.duration - deadTime)
  const occupied: [number, number][] = []
  for (const s of spans) {
    if (s.status === 'mana' || s.status === 'summon') continue
    const lo = Math.max(0, s.start)
    const completed = s.status === 'cast' || s.status === 'instant'
    const hi = Math.min(f.duration, completed ? Math.max(s.end, s.start + 1.5) : s.end)
    if (hi <= lo) continue
    const last = occupied.at(-1)
    if (last && lo <= last[1]) last[1] = Math.max(last[1], hi)
    else occupied.push([lo, hi])
  }
  const castingSeconds = occupied.reduce(
    (sum, [a, b]) => sum + Math.max(0, b - a - overlapLength(a, b, deadSpans)),
    0,
  )
  const activePercent = aliveSeconds > 0 ? Math.min(100, (100 * castingSeconds) / aliveSeconds) : 0

  const idleGaps: IdleGap[] = []
  // Use the same occupied intervals as the activity calculation. Death
  // splits an idle period instead of counting the corpse time as inactivity.
  let prevEnd = 0
  const busy = [...occupied, ...deadSpans].sort((a, b) => a[0] - b[0])
  busy.push([f.duration, f.duration])
  for (const [from, to] of busy) {
    if (from - prevEnd >= idleThreshold)
      idleGaps.push({ from: prevEnd, to: from, duration: +(from - prevEnd).toFixed(2) })
    prevEnd = Math.max(prevEnd, to)
  }

  const counts: Record<CastStatus, number> = {
    cast: 0,
    instant: 0,
    failed: 0,
    interrupted: 0,
    summon: 0,
    mana: 0,
  }
  const bySpell = new Map<string, SpellSummary>()
  for (const s of spans) {
    counts[s.status]++
    const key = s.spellId ? '#' + s.spellId : s.spell
    const row = bySpell.get(key) ?? {
      key,
      spell: s.spell,
      spellId: s.spellId,
      count: 0,
      failed: 0,
      interrupted: 0,
      amount: 0,
      excess: 0,
    }
    row.count++
    if (s.status === 'failed') row.failed++
    if (s.status === 'interrupted') row.interrupted++
    if (s.status !== 'mana') {
      row.amount += s.amount ?? 0
      row.excess += s.excess ?? 0
    }
    bySpell.set(key, row)
  }

  return {
    actorId,
    spans,
    idleGaps,
    deaths,
    deadSpans,
    aliveSeconds,
    castingSeconds,
    activePercent,
    longestIdle: idleGaps.reduce((m, g) => Math.max(m, g.duration), 0),
    counts,
    spells: [...bySpell.values()].sort((a, b) => b.count - a.count || b.amount - a.amount),
  }
}

/** Synchronize a tank or dead player's HP/damage stream with every healer's
 * cast timeline to pinpoint healing gaps ("断疗排查"). */
export function buildHealingGaps(
  f: Fight,
  targetId: string,
  gapThreshold = 3.0,
): TargetHealingAnalysis {
  const actorMap = new Map(f.actors.map((a) => [a.id, a]))
  const target = actorMap.get(targetId)
  const hpTrace = (target?.samples ?? [])
    .filter((s) => s.t >= 0 && s.t <= f.duration && s.max > 0)
    .map((s) => ({
      t: s.t,
      hp: s.hp,
      max: s.max,
      pct: Math.max(0, Math.min(100, (100 * s.hp) / s.max)),
    }))
  const { deaths, spans: deadSpans } = deadIntervals(f, targetId)
  const incomingHits: LogEvent[] = []
  const incomingHeals: LogEvent[] = []
  const healerIds = new Set<string>()
  const healedOnTarget = new Map<string, { eff: number; over: number }>()

  for (const e of f.events) {
    if (e.t < 0 || e.t > f.duration) continue
    if (e.dst === targetId && e.kind === 'damage' && (e.amount ?? 0) > 0) {
      incomingHits.push(e)
    }
    if (e.kind === 'heal' || e.kind === 'absorb') {
      const srcActor = actorMap.get(e.src)
      const credit = srcActor?.kind === 'player' ? srcActor.id : srcActor?.owner
      // A fully overhealing direct heal still landed and ends a no-heal gap.
      if (credit && actorMap.get(credit)?.kind === 'player' && ((e.amount ?? 0) > 0 || (e.excess ?? 0) > 0)) {
        if (e.dst === targetId) {
          incomingHeals.push(e)
          healerIds.add(credit)
          const h = healedOnTarget.get(credit) ?? { eff: 0, over: 0 }
          h.eff += e.amount ?? 0
          h.over += e.excess ?? 0
          healedOnTarget.set(credit, h)
        } else if (e.heal === credit) {
          healerIds.add(credit)
        }
      }
    }
  }

  // Detect healing gaps: stretches >= gapThreshold with zero direct heals/shields
  // on target while alive AND target either took damage, dipped below 85% HP, or died.
  const directHeals = incomingHeals.filter((e) => !e.periodic).map((e) => e.t)
  const hotTimes = incomingHeals.filter((e) => e.periodic).map((e) => e.t)
  const anchors = [0, ...directHeals, ...deadSpans.flat(), f.duration].sort((a, b) => a - b)
  const gaps: HealingGap[] = []
  for (let i = 1; i < anchors.length; i++) {
    const from = anchors[i - 1]
    const to = anchors[i]
    const dur = to - from
    if (dur < gapThreshold) continue
    if (overlapLength(from, to, deadSpans) > 0) continue
    const hits = incomingHits.filter((h) => h.t >= from && h.t <= to)
    const damageTaken = hits.reduce((sum, h) => sum + (h.amount ?? 0), 0)
    const samplesInGap = hpTrace.filter((s) => s.t >= from && s.t <= to)
    const lowestPct = samplesInGap.length
      ? Math.min(...samplesInGap.map((s) => s.pct))
      : undefined
    const endedInDeath = deaths.some((d) => d >= to - 0.1 && d <= to + 1.0)
    const danger =
      endedInDeath ||
      (lowestPct != null && lowestPct < 85 && damageTaken > 0) ||
      (lowestPct == null && damageTaken > 0 && hits.length >= 2)
    if (!danger) continue
    const hotsCount = hotTimes.filter((t) => t > from && t < to).length
    gaps.push({
      from: +from.toFixed(3),
      to: +to.toFixed(3),
      duration: +dur.toFixed(2),
      damageTaken,
      ...(lowestPct != null ? { lowestPct: +lowestPct.toFixed(1) } : {}),
      endedInDeath,
      hotsCount,
    })
  }
  gaps.sort((a, b) => Number(b.endedInDeath) - Number(a.endedInDeath) || b.duration - a.duration)

  // Keep players with at least 10% of the top healer's output or who healed the target.
  const healTotals = new Map<string, number>()
  for (const e of f.events) {
    if (e.heal && e.amount) healTotals.set(e.heal, (healTotals.get(e.heal) ?? 0) + e.amount)
    if (e.kind === 'absorb' && e.amount) {
      const credit = actorMap.get(e.src)?.owner || e.src
      if (healerIds.has(credit)) healTotals.set(credit, (healTotals.get(credit) ?? 0) + e.amount)
    }
  }
  const topHealer = Math.max(1, ...healTotals.values())
  const activeHealers = [...healerIds]
    .filter((id) => healedOnTarget.has(id) || (healTotals.get(id) ?? 0) >= topHealer * 0.1)
    .map((id) => actorMap.get(id)!)
    .filter(Boolean)

  const lanes: HealerLane[] = activeHealers
    .map((actor) => {
      const timeline = buildCastTimeline(f, actor.id, { includeMana: false })
      const spans = timeline.spans.map((s) => ({
        ...s,
        onTarget: s.dst === targetId || Boolean(s.targets?.includes(targetId)),
      }))
      const stats = healedOnTarget.get(actor.id)
      return {
        actor,
        spans,
        totalOnTarget: stats?.eff ?? 0,
        overhealOnTarget: stats?.over ?? 0,
        castsOnTarget: spans.filter((s) => s.onTarget).length,
        deadSpans: timeline.deadSpans,
      }
    })
    .sort((a, b) => b.totalOnTarget - a.totalOnTarget || b.castsOnTarget - a.castsOnTarget)

  return {
    targetId,
    hpTrace,
    deaths,
    deadSpans,
    incomingHits,
    incomingHeals,
    gaps,
    lanes,
  }
}

/** Suggest the best initial target for healing-gap diagnosis: first dead player,
 * else the player who took the most damage (typically the Main Tank). */
export function defaultHealingTarget(f: Fight): string {
  const players = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const firstDeath = f.events.find((e) => e.kind === 'death' && players.has(e.dst))
  if (firstDeath) return firstDeath.dst
  const taken = new Map<string, number>()
  for (const e of f.events) {
    if (e.taken && e.amount && players.has(e.taken))
      taken.set(e.taken, (taken.get(e.taken) ?? 0) + e.amount)
  }
  const top = [...taken.entries()].sort((a, b) => b[1] - a[1])[0]
  return top?.[0] ?? f.actors.find((a) => a.kind === 'player')?.id ?? ''
}
