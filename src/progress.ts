import { clock } from './analysis.ts'
import { raidName } from './art.ts'
import { bossTrace } from './attempts.ts'
import { identifyBoss } from './catalog.ts'
import { localName } from './locale.ts'
import { fightPhases } from './phases.ts'
import { deathTimeline, defeated } from './scene.ts'
import type { Actor, Fight, Sample } from './model.ts'

/** What is known of a boss after a pull. A result that is kept has no more than this. */
export type Reading = { npc: string; down: boolean; low?: Pick<Sample, 'hp' | 'max'> }
type Named = Reading & { name: string }
type Unit = Named & { low?: Sample; max: number }
type Remains<U extends Reading> = {
  units: U[]
  /** Bosses still up, out of all this fight has. */
  left: number
  of: number
  /** The health all of them have left, as a share of one boss each. */
  rest: number
  /** The one whose health tells how far the pull got. Left out when several bosses count. */
  bar?: U
}
/** How far a pull got that did not end with a kill. */
export type Progress = Remains<Unit> & {
  f: Fight
  /** The best of several pulls on this boss. */
  closest: boolean
}

// Encounters whose bosses share one health bar.
const pooled = new Set([3340, 3347, 3485])
// Gharalis gets up again with full health. Kathris, who leaves his body when he falls, keeps
// what she lost, and the fight ends with her.
const gharalis = 3345
export const kathris = '254472'
export const encounterOf = (f: Fight) => identifyBoss(f)?.encounter || f.encounter
type Health = NonNullable<Reading['low']>
const share = (s: Health) => (s.hp <= 1 ? 0 : s.hp / s.max)
const rest = (u: Reading) => (u.low ? share(u.low) : 1)
const fullHealth = (a: Actor) => a.samples.reduce((max, s) => (s.max > max ? s.max : max), 0)
const npcOf = (a: Actor) => a.id.split('-')[5] || a.name
const healthOf = (f: Fight, a: Actor) =>
  f.result === 'kill'
    ? undefined
    : bossTrace({ ...f, actors: [{ ...a, kind: 'boss' }] }, f.duration)
const units = new WeakMap<Fight, Unit[]>()
/** Each boss of a fight. A kill has no lowest health. */
export function read(f: Fight) {
  const known = units.get(f)
  if (known) return known
  let bosses = f.actors.filter((a) => a.kind === 'boss')
  const several = bosses.length > 1
  const life = several || f.result === 'partial' ? deathTimeline(f) : new Map()
  if (several) {
    // An ally the raid has to heal can carry the encounter's name too. Count what was fought.
    const fought = new Set(life.keys())
    for (const e of f.events) if (e.kind === 'damage' && e.damage) fought.add(e.dst)
    bosses = bosses.filter((a) => fought.has(a.id))
  }
  let list = bosses.map((a: Actor): Unit => {
    const health = healthOf(f, a)
    // Several bosses can fall over at 1 health and wait there for the others.
    const fallen = several && !!health && !share(health.points.at(-1)!)
    return {
      npc: npcOf(a),
      name: a.name,
      down: fallen || defeated(life, a, f.duration),
      low: health?.low,
      max: fullHealth(a),
    }
  })
  if (list.length && pooled.has(encounterOf(f))) {
    const low = list.reduce((min, u) => (rest(u) < rest(min) ? u : min))
    list = [{ ...low, npc: 'shared', down: list.some((u) => u.down) }]
  }
  const second = encounterOf(f) === gharalis && f.actors.find((a) => npcOf(a) === kathris)
  const low = second && healthOf(f, second)?.low
  // Until he falls for the first time she is somewhere at full health.
  if (low && (share(low) < 1 || !list.some(rest)))
    list = [
      ...list.map((u) => ({ ...u, down: true })),
      { npc: kathris, name: second.name, down: list.every((u) => u.down), low, max: fullHealth(second) },
    ]
  units.set(f, list)
  return list
}

/** The full health of the bosses in two pulls when it is not the same, as after a hotfix. Of
 * several bosses only the ones both pulls met are added up. */
export function otherHealth(a: Fight, b: Fight): [number, number] | undefined {
  const [first, second] = [a, b].map((f) => new Map(read(f).map((u) => [u.npc, u.low?.max ?? u.max])))
  const both = [...first].filter(([npc, max]) => max && second.get(npc))
  const sums: [number, number] = [
    both.reduce((sum, [, max]) => sum + max, 0),
    both.reduce((sum, [npc]) => sum + second.get(npc)!, 0),
  ]
  return sums[0] !== sums[1] ? sums : undefined
}

/** What each of these pulls on one boss left standing. Nothing for kills and without health. */
export function remains<U extends Reading>(
  pulls: readonly { kill: boolean; units: U[] }[],
  encounter: number,
): (Remains<U> | undefined)[] {
  // A pull that ended early may not have met every boss. The others tell how many there are.
  const met = new Map<string, number>()
  for (const { units } of pulls) {
    const here = new Map<string, number>()
    for (const { npc } of units) here.set(npc, (here.get(npc) || 0) + 1)
    for (const [npc, n] of here) met.set(npc, Math.max(n, met.get(npc) || 0))
  }
  const of = [...met.values()].reduce((sum, n) => sum + n, 0)
  return pulls.map(({ kill, units }) => {
    const up = units.filter((u) => !u.down)
    const unseen = of - units.length
    if (kill || !(unseen + up.length) || !units.some((u) => u.low)) return
    const bar = of === 1 || encounter === gharalis ? up[0] : undefined
    const over = up.reduce((sum, u) => sum + rest(u), unseen)
    return { units, left: unseen + up.length, of, rest: over, bar }
  })
}

/** By fight ID. Nothing for kills and for pulls without health samples. */
export function progressOf(all: readonly Fight[]) {
  const groups = new Map<string, Fight[]>()
  for (const f of all) {
    if (f.result === 'pack') continue
    const key = raidName(f) + '/' + (encounterOf(f) || f.name)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(f)
  }
  const found = new Map<string, Progress>()
  for (const group of groups.values()) {
    if (group.every((f) => f.result === 'kill')) continue
    const ranked: Progress[] = []
    const pulls = group.map((f) => ({ kill: f.result === 'kill', units: read(f) }))
    for (const [i, left] of remains(pulls, encounterOf(group[0])).entries()) {
      if (!left) continue
      const p = { ...left, f: group[i], closest: false }
      found.set(p.f.id, p)
      ranked.push(p)
    }
    ranked.sort((a, b) => a.rest - b.rest)
    if (ranked.length > 1 && ranked[0].rest < ranked[1].rest) ranked[0].closest = true
  }
  return found
}

const percent = (s: Health) => (share(s) && Math.max(0.1, 100 * share(s))).toFixed(1) + '%'
/** Whose health it is when the fight has the name of another boss. */
const whose = ({ units, bar }: Remains<Named>) => (bar && bar !== units[0] ? localName(bar.name) : '')
/** The label and the value, for example 「最低」 and 「7.0%」. */
export function progressText(p: Remains<Named> & { closest: boolean }, en: boolean) {
  const { left, of, bar, closest } = p
  const who = whose(p)
  const label = closest ? (en ? 'Closest' : '最接近') : bar && !who ? (en ? 'Lowest' : '最低') : ''
  const value = bar
    ? percent(bar.low!)
    : en
      ? left + '/' + of + ' left'
      : '剩 ' + left + '/' + of
  return { label, who, value }
}
/** The same in one line, for example 「最接近 5.0%」. */
export const progressLine = (p: Progress, en: boolean) =>
  Object.values(progressText(p, en)).filter(Boolean).join(' ')

/** The guide phase a pull was in. A phase that is only estimated is left out. */
function phaseAt(f: Fight, t: number, en: boolean) {
  const stages = fightPhases(f)
  const span = stages?.spans.filter((s) => s.start <= t).at(-1)
  return span && !span.approx ? stages!.phases[span.index].name[+en] : ''
}
export function progressNote(p: Progress, en: boolean) {
  const { f, units, bar } = p
  const comma = en ? ', ' : '，'
  const low = bar?.low
  const who = whose(p)
  const phase = who ? '' : phaseAt(f, low?.t ?? f.duration, en)
  // A council's phases carry the name of the boss who is in charge.
  const context = low ? [clock(low.t), phase] : [phase && (en ? 'phase: ' : '阶段：') + phase]
  const inside = context.filter(Boolean).join(comma)
  const state = (u: Unit) => (u.down ? (en ? 'down' : '已倒下') : u.low ? percent(u.low) : '—')
  return (
    (low
      ? (en ? 'Lowest ' + (who || 'boss') + ' health ' : (who || '首领') + '最低 ') + percent(low)
      : units.map((u) => localName(u.name) + ' ' + state(u)).join(comma)) +
    (!inside ? '' : en ? ' (' + inside + ')' : '（' + inside + '）')
  )
}
