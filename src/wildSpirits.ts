import type { Fight, LogEvent } from './model.ts'

export const WILD_KING = 3349
const summon = 1269510
const fixate = 1327369
const detonate = 1269508
const spirit = (id: string) => id.startsWith('Creature-') && id.split('-')[5] === '256654'

export type Fixate = {
  who: string
  t: number
  applied: boolean
  removed?: number
}
export type Impact = { who: string; amount: number; lethal: boolean }
export type Detonation = {
  id: string
  number: number
  t: number
  start?: number
  target?: Fixate
  history: Fixate[]
  hits: Impact[]
  misses: LogEvent[]
  damage: number
}
type Trace = { id: string; start?: number; events: LogEvent[] }

// One spirit can change targets. The disappearing aura and the self-kill
// sometimes straddle a server tick. Never revive an older, broken fixate.
const sameTick = 0.25
function explosion(trace: Trace, index: number, players: Set<string>): Detonation | undefined {
  const history: Fixate[] = []
  const hits = new Map<string, Impact>()
  const misses: LogEvent[] = []
  let t: number | undefined
  let damage = 0
  for (const e of trace.events) {
    const player = players.has(e.dst)
    if (e.spellId === fixate && player) {
      const last = history.at(-1)
      if (e.kind === 'remove' && !e.stackDown && last?.who === e.dst) {
        last.removed ??= e.t
      } else if (t === undefined && (e.kind === 'cast' || (e.kind === 'debuff' && !e.stackDown))) {
        if (last?.who !== e.dst || last.removed !== undefined) {
          history.push({ who: e.dst, t: e.t, applied: e.kind === 'debuff' })
        } else if (e.kind === 'debuff') last.applied = true
      }
      continue
    }
    if (e.spellId !== detonate) continue
    // SPELL_INSTAKILL targets the spirit itself. A partial log may have only
    // the individual hits or misses. All belong to this one source GUID.
    if (e.kind === 'damage' && e.dst === trace.id) t ??= e.t
    else if (player && (e.kind === 'damage' || e.kind === 'miss')) {
      t ??= e.t
      if (e.kind === 'miss') misses.push(e)
      else if (e.amount && e.amount > 0) {
        const hit = hits.get(e.dst) ?? { who: e.dst, amount: 0, lethal: false }
        hit.amount += e.amount
        hit.lethal ||= (e.excess ?? 0) > 0
        hits.set(e.dst, hit)
        damage += e.amount
      }
    }
  }
  if (t === undefined) return
  const last = history.at(-1)
  const target = last && (last.removed === undefined || last.removed + sameTick >= t) ? last : undefined
  return {
    id: trace.id, number: index + 1, t, start: trace.start, history, target,
    hits: [...hits.values()].sort((a, b) => b.amount - a.amount), misses, damage,
  }
}

function compute(f: Fight) {
  const players = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const traces = new Map<string, Trace>()
  let summoned = 0
  for (const e of f.events) {
    const spawn = e.kind === 'summon' && e.spellId === summon
    if (!spawn && e.spellId !== fixate && e.spellId !== detonate) continue
    const id = spawn ? e.dst : e.src
    if (!spirit(id)) continue
    let trace = traces.get(id)
    if (!trace) {
      trace = { id, events: [] }
      traces.set(id, trace)
    }
    if (spawn && trace.start === undefined) {
      trace.start = e.t
      summoned++
    } else if (!spawn) trace.events.push(e)
  }
  const blasts = [...traces.values()]
    .map((trace, i) => explosion(trace, i, players))
    .filter((b): b is Detonation => !!b)
    .sort((a, b) => a.t - b.t || a.number - b.number)
  return {
    summoned, observed: traces.size, blasts,
    multi: blasts.filter((b) => b.hits.length > 1).length,
    unknown: blasts.filter((b) => !b.target).length,
    damaged: blasts.filter((b) => b.hits.length > 0).length,
    damage: blasts.reduce((sum, b) => sum + b.damage, 0),
  }
}
export type SpiritReport = ReturnType<typeof compute>
const reports = new WeakMap<Fight, SpiritReport>()
export function spiritReport(f: Fight) {
  if (f.encounter !== WILD_KING) return null
  let data = reports.get(f)
  if (!data) {
    data = compute(f)
    reports.set(f, data)
  }
  return data
}
