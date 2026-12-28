import { fightName, type Roster } from './analysis.ts'
import { picture, spellIcon, spellPicture } from './art.ts'
import { spansFor } from './auras.ts'
import { covered, type Span } from './insights.ts'
import { enchantName, item, itemName, type TalentNode } from './loadout.ts'
import { gearFacts } from './lootDetails.ts'
import { language, t } from './locale.ts'
import { extraGearMp5, manaKind, regenDuration, setMp5, sourceItems } from './manaCatalog.ts'
import {
  castingRegen, effectName, evidenceName, evidenceStatus, kindLabel, manaEvidence,
  manaOrigin, manaSets, procSets, setLabel, type ManaEvidence, type ManaSet,
} from './manaEvidence.ts'
import { manaSeries, secondsAlive, type ManaPoint } from './manaCurve.ts'
import { manaTerms, type ManaTerm } from './manaTerms.ts'
import type { Actor, Fight, ManaGain } from './model.ts'
import { deathTimeline, type Down } from './scene.ts'
import { isManaItem } from './supplyCatalog.ts'

export type ManaSource = {
  id: number
  name: string
  amount: number
  waste: number
  events: ManaGain[]
  talent?: TalentNode
  /** Uses with actual linked ticks. An unanchored tick alone does not imply a use. */
  uses?: number
}
/** What the samples of the mana bar say, all sources together. The two figures are left out when
 * the samples cover less than half of the time. */
export type ManaObservation = {
  /** Time between samples that follow each other closely. */
  seconds: number
  /** The logged gains and the rest. */
  total?: number
  /** Rises that no logged gain accounts for. */
  rest?: number
}
/** `cut`: the log has no begin or no end for it, so its length is a guess. */
export type BuffWindow = Span & { cut: boolean }
export type RegenWindow = {
  id: number
  name: string
  spans: BuffWindow[]
  seconds: number
  /** At least one window is cut. Such a window counts for the uptime and nothing else. */
  incomplete: boolean
  triggers: number
  talent?: TalentNode
  observed?: ManaObservation
  /** Modelled additional Spirit regeneration before caps, never part of the gains. */
  estimate?: [number, number]
}
export type ManaMember = {
  actor: Actor
  amount: number
  waste: number
  sources: ManaSource[]
  buffs: RegenWindow[]
  gear: { id: number; slot: number; mp5: number; icon: string; enchant?: number; temp?: number; set?: ManaSet }[]
  mechanisms: ManaEvidence[]
  /** Seconds of the fight without the time he lay dead. */
  alive: number
  /** The samples with the least mana and the last one. Without any, there is nothing observed. */
  low?: ManaPoint
  last?: ManaPoint
  observed?: ManaObservation
}
export type ManaReport = {
  members: ManaMember[]
  sources: ManaSource[]
  amount: number
  waste: number
  tracked: boolean
}

// A shared proc is evidence for a particular set only with a unique qualifying snapshot.
export function manaName({ id, name }: Pick<ManaSource, 'id' | 'name'>, actor?: Actor) {
  const label = effectName(id, name)
  const sets = actor && procSets(id, actor)
  return sets?.length === 1 ? label + ' · ' + setLabel(sets[0]) : label
}

// Use the inventory art for identifiable items. Life Tap's energize event
// shares a texture with Judgement, so prefer the familiar cast artwork.
export function manaPicture(id: number) {
  if (id === 31818) return spellPicture(1454)
  const gear = sourceItems.get(id)
  const key = gear && item(gear)?.icon
  return key ? 'spell/' + key : ''
}
export function manaIcon(id: number, name: string) {
  const key = manaPicture(id)
  return (key && picture(key)) || spellIcon(id, name)
}

const enchantMp5 = new Map<number, number>([
  [2565, 4],
  [2590, 4],
  [2715, 5],
  [7882, 5],
  [2624, 4],
  [2625, 8],
  [2629, 12],
  [7099, 8],
  [2363, 1], [2364, 1], [2365, 1],
  [2366, 2], [2367, 2], [2368, 2],
  [2369, 3], [2370, 3],
  [2371, 4], [2372, 4], [2373, 4],
  [2374, 5], [2375, 5],
  [2376, 6], [2377, 6], [2378, 6],
  [2379, 7], [2380, 7],
  [2381, 8], [2382, 8], [2383, 8],
  [2384, 9], [2385, 9],
  [2386, 10], [2387, 10], [2388, 10],
  [2389, 11], [2390, 11],
  [2391, 12], [2392, 12], [2393, 12],
  [2394, 13], [2395, 13],
  [2396, 14], [2397, 14], [2398, 14],
  [2399, 15], [2400, 15],
])

/** Only the unconditional MP5 stat on gear, enchants and weapon oils at pull time.
 * Conditional procs, Spirit and elapsed time cannot establish an amount received. */
export function manaGear(actor: Actor): ManaMember['gear'] {
  const rows: ManaMember['gear'] = (actor.gear ?? []).flatMap(({ id, enchant, temp }, slot) => {
    const base = (id && (gearFacts(id)?.stats?.[43] || extraGearMp5.get(id))) || 0
    const perm = (enchant && enchantMp5.get(enchant)) || 0
    const oil = (temp && enchantMp5.get(temp)) || 0
    const mp5 = base + perm + oil
    return mp5 > 0
      ? [{
          id,
          slot,
          mp5,
          icon: item(id)?.icon ?? '',
          ...(perm ? { enchant } : {}),
          ...(oil ? { temp } : {}),
        }]
      : []
  })
  for (const set of manaSets(actor)) for (const { set: id, pieces, mp5 } of setMp5) {
    if (id !== set.id || pieces > set.count) continue
    rows.push({ id: set.item, slot: -id, mp5, icon: item(set.item)?.icon ?? '', set: { ...set, pieces } })
  }
  return rows
}

export function manaGearName({ id, slot, enchant, temp, set }: ManaMember['gear'][number], en: boolean) {
  if (set) return setLabel(set, en)
  const type = slot === 12 || slot === 13 ? (en ? 'Trinket' : t('饰品'))
    : slot === 15 ? (en ? 'Main hand' : t('主手'))
    : slot === 16 ? (en ? 'Off hand' : t('副手'))
    : slot === 17 ? (en ? 'Ranged' : t('远程')) : ''
  const parts = [(type && type + ' · ') + itemName(id, en)]
  if (enchant) parts.push(enchantName(enchant, en))
  if (temp) parts.push(enchantName(temp, en))
  return parts.join(' · ')
}

// Verified Forever Spirit curve. Show a range for casting vs idle time, not
// fabricated ticks. A passive boost can coexist with direct energize events.
const spiritRate = (spirit: number) => Math.min(spirit / 4, 6.25 + spirit / 8)
/** Rates from the opening attributes, before caps or changes of buffs in combat. */
export function spiritBaseline(actor: Actor) {
  const spirit = actor.attributes?.spirit
  if (!spirit || spirit <= 0 || actor.opening?.some((a) => regenDuration.has(a.spell))) return
  const pct = castingRegen(actor)
  const idle = spiritRate(spirit) * 5
  return { spirit, pct, idle: +idle.toFixed(1), casting: +(idle * pct / 100).toFixed(1) }
}
/** The windows with both ends. Only they say what happened while the buff was up. */
const whole = (buff: RegenWindow) => buff.spans.filter((s) => !s.cut)
function estimate(actor: Actor, buff: RegenWindow, other: Span[]): [number, number] | undefined {
  const baseline = spiritBaseline(actor)
  const spans = whole(buff)
  if (!baseline || !spans.length || ![29166, 12051, 23684, 1299796].includes(buff.id)) return
  // Avoid assigning the same Spirit increase to two overlapping effects.
  if (spans.some((s) => other.some((p) =>
    p.begin.spellId !== buff.id && s.first < p.last && p.first < s.last))) return
  const { spirit, pct } = baseline
  const casting = pct / 100, seconds = covered(spans)
  if (buff.id === 29166 || buff.id === 12051) {
    const rate = spiritRate(spirit) * seconds
    const multiplier = buff.id === 29166 ? 5 : 16
    return [Math.round((multiplier - 1) * rate), Math.round((multiplier - casting) * rate)]
  }
  // Only the actual +150 Spirit proc gets the Blue Dragon estimate. Other same-name IDs differ.
  const boosted = buff.id === 23684 ? spirit + 150 : spirit * 2
  const extra = (spiritRate(boosted) - spiritRate(spirit)) * seconds
  return [Math.round(casting * extra), Math.round(extra)]
}
const tidy = (n: number) => +n.toFixed(4)
type Tally = { seconds: number; rest: number }
/** The two figures of a stretch of time, unless its samples are too sparse to tell. */
function observation(tally: Tally, logged: number, time: number): ManaObservation {
  const seconds = tidy(tally.seconds), rest = tidy(tally.rest)
  return seconds * 2 < time ? { seconds } : { seconds, total: tidy(logged + rest), rest }
}
function measureRises(f: Fight, row: ManaMember, deaths: Down[], gains: ManaGain[]) {
  const { points, low } = manaSeries(f, row.actor, deaths)
  if (!low) return
  row.low = low
  row.last = points.at(-1)
  const all: Tally = { seconds: 0, rest: 0 }
  const windows = row.buffs.map((buff) => ({ buff, spans: whole(buff), seconds: 0, rest: 0 }))
  let gain = 0
  // The parser keeps the last snapshot at each timestamp. Each accepted
  // gain can explain a rise in exactly one (previous, current] interval.
  // A gain flagged afterSnap arrived after a same-ms snapshot, so it belongs
  // to the following interval rather than the one ending at that timestamp.
  // A debit can mask a gain. Only deduct up to the rise in that same
  // interval, never carry the difference over to a later tick.
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    if (b.start && !b.gap) continue
    while (gain < gains.length && (gains[gain].t < a.t || (gains[gain].t === a.t && !gains[gain].afterSnap))) gain++
    let logged = 0
    while (gain < gains.length && (gains[gain].t < b.t || (gains[gain].t === b.t && !gains[gain].afterSnap)))
      logged += gains[gain++].amount
    const rest = Math.max(0, b.power - a.power - logged)
    const add = (to: Tally) => {
      to.rest += rest
      if (!b.gap) to.seconds += b.t - a.t
    }
    add(all)
    for (const w of windows) if (w.spans.some((s) => s.first <= a.t && b.t < s.last)) add(w)
  }
  row.observed = observation(all, row.amount, row.alive)
  for (const w of windows) {
    if (!w.spans.length) continue
    const during = gains.filter((g) => w.spans.some((s) => s.first <= g.t && g.t < s.last))
    w.buff.observed = observation(w, during.reduce((n, g) => n + g.amount, 0), covered(w.spans))
  }
}
function regenWindows(f: Fight, team: Map<string, ManaMember>) {
  const observed = new Map<string, Span[]>()
  for (const span of spansFor(f)) {
    const { dst, spellId } = span.begin
    if (!team.has(dst) || span.aura !== 'buff' || !spellId || !regenDuration.has(spellId)) continue
    const list = observed.get(dst) ?? []
    list.push(span)
    observed.set(dst, list)
  }
  for (const [who, spans] of observed) {
    const row = team.get(who)!
    const groups = new Map<number, RegenWindow>()
    const capped: Span[] = []
    for (const span of spans) {
      const id = span.begin.spellId!
      const b = groups.get(id) ?? {
        id, name: span.begin.spell, seconds: 0, triggers: 0, incomplete: false, spans: [] as BuffWindow[],
      }
      const renewals = span.renewals ?? []
      const firstRefresh = span.missingStart && span.begin.extra === '刷新'
      b.triggers += Number(!span.missingStart || firstRefresh) + renewals.length
      const limit = regenDuration.get(id)!
      // A missing start can cover at most one proc before the first observed refresh or removal.
      let begin = span.begin
      let first = span.missingStart ? Math.max(span.first, begin.t - limit) : span.first
      let end = (firstRefresh ? begin.t : first) + limit
      const append = (last: number, cut: boolean) => {
        b.incomplete ||= cut
        const bounded = { ...span, begin, cut, first, last }
        b.spans.push(bounded)
        capped.push(bounded)
      }
      for (const renewal of renewals) {
        // Don't bridge a gap just because the log missed the previous removal.
        if (renewal.t > end + .5) {
          append(end, true)
          begin = renewal
          first = begin.t
        }
        end = renewal.t + limit
      }
      const cut = begin !== span.begin || span.missingStart || span.missingEnd || span.last > end + .5
      append(cut ? Math.min(span.last, end) : span.last, cut)
      groups.set(id, b)
    }
    for (const b of groups.values()) {
      b.spans.sort((a, c) => a.first - c.first)
      b.seconds = covered(b.spans)
      if (!row.sources.some((s) => s.id === b.id)) b.estimate = estimate(row.actor, b, capped)
      row.buffs.push(b)
    }
  }
}
/** Only self-used items can repeat the same log entry. Keep simultaneous procs. */
export function* manaEvents(f: Fight, recipient?: string) {
  const items = new Set<string>()
  const players = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  for (const event of f.mana ?? []) {
    if ((recipient && event.dst !== recipient) || !players.has(event.dst) || event.t < 0 || event.t > f.duration) continue
    if (isManaItem(event.spellId) && !event.periodic && (!event.src || event.src === event.dst)) {
      const key = [event.dst, event.t, event.spellId].join('|')
      if (items.has(key)) continue
      items.add(key)
    }
    yield event
  }
}
const byAmount = (a: { amount: number; waste: number }, b: { amount: number; waste: number }) =>
  b.amount - a.amount || b.waste - a.waste
function collect(map: Map<number, ManaSource>, event: ManaGain) {
  const source = map.get(event.spellId) ?? {
    id: event.spellId, name: event.spell, amount: 0, waste: 0, events: [] as ManaGain[],
  }
  source.amount = tidy(source.amount + event.amount)
  source.waste = tidy(source.waste + event.waste)
  source.events.push(event)
  map.set(event.spellId, source)
}
export function manaReport(f: Fight): ManaReport {
  const team = new Map<string, ManaMember>()
  const sources = new Map<number, ManaSource>()
  const personal = new Map<string, Map<number, ManaSource>>()
  const gains = new Map<string, ManaGain[]>()
  const deaths = deathTimeline(f)
  let amount = 0, waste = 0
  for (const actor of f.actors) if (actor.kind === 'player') {
    team.set(actor.id, {
      actor, amount: 0, waste: 0, sources: [], buffs: [], mechanisms: [], gear: f.mana ? manaGear(actor) : [],
      alive: secondsAlive(f, deaths.get(actor.id) ?? []),
    })
    personal.set(actor.id, new Map())
    gains.set(actor.id, [])
  }
  for (const event of manaEvents(f)) {
    const row = team.get(event.dst)
    if (!row) continue
    amount = tidy(amount + event.amount)
    waste = tidy(waste + event.waste)
    row.amount = tidy(row.amount + event.amount)
    row.waste = tidy(row.waste + event.waste)
    collect(sources, event)
    collect(personal.get(event.dst)!, event)
    gains.get(event.dst)!.push(event)
  }
  for (const [id, row] of team) row.sources = [...personal.get(id)!.values()].sort(byAmount)
  if (f.mana) {
    regenWindows(f, team)
    manaEvidence(f, team)
    for (const [id, row] of team) measureRises(f, row, deaths.get(id) ?? [], gains.get(id)!)
  }
  // A pull with only spending still has a useful mana trace.
  const members = [...team.values()].filter((m) =>
    m.sources.length || m.low || (m.actor.spec !== 1488 && m.actor.spec !== 1491 &&
      (m.buffs.length || m.gear.length || m.mechanisms.length))).sort(byAmount)
  return { members, sources: [...sources.values()].sort(byAmount), amount, waste, tracked: !!f.mana }
}

/** A passive-only member can still open their detail from the other reports. */
const membersForFight = new WeakMap<Fight, Set<string>>()
export function usesMana(f: Fight, actor: Actor) {
  if (!f.mana || actor.kind !== 'player') return false
  if (f.mana.some((gain) => gain.dst === actor.id) || actor.samples.some((s) => s.resource === 0 && !!s.cap)) return true
  if (!membersForFight.has(f)) membersForFight.set(f, new Set(manaReport(f).members.map((m) => m.actor.id)))
  return membersForFight.get(f)!.has(actor.id)
}

/** Filter the ranking by spell while preserving the full detail for each player. */
export function manaRanking(report: ManaReport, spell = 0) {
  return report.members.flatMap((member) => {
    const source = spell ? member.sources.find((s) => s.id === spell) : member
    return source ? [{ member, amount: source.amount, waste: source.waste }] : []
  }).sort(byAmount)
}

/** What the samples say has columns of its own and never counts as a gain. */
export function manaTable(r: Roster, report: ManaReport) {
  const en = language()
  const head = (cn: string, us: string) => (en ? us : t(cn))
  const term = (key: ManaTerm) => head(...manaTerms[key])
  const columns = [
    head('成员', 'Player'),
    head('技能 ID', 'Spell ID'),
    head('来源', 'Source'),
    term('count'),
    term('gained'),
    term('waste'),
    head('增益次数', 'Buff starts'),
    head('持续（秒）', 'Uptime (s)'),
    head('起止不全', 'Partial'),
    term('during'),
    head('理论回蓝下限', 'Potential, low'),
    head('理论回蓝上限', 'Potential, high'),
    head('采样覆盖（秒）', 'Sampled (s)'),
    term('total'),
    term('rest'),
    head('来源类别', 'Category'),
    head('证据', 'Evidence'),
    head('固定每 5 秒回蓝', 'Fixed mana per 5 s'),
    head('关联编号', 'Related ID'),
    head('周期回蓝跳数', 'Mana ticks'),
    head('匹配到回蓝跳数的使用次数', 'Uses with matched ticks'),
    head('完全溢出次数', 'Fully wasted gains'),
    head('天赋等级', 'Talent rank'),
  ]
  const rows: (string | number | undefined)[][] = [columns]
  const none = (n: number) => Array(n).fill('')
  for (const { actor, sources, buffs, observed, gear, mechanisms } of report.members) {
    const who = r.name(actor.id)
    const related = (s: ManaSource | RegenWindow) => [...manaOrigin(s.id, actor, s.talent).ids].join(' / ')
    for (const s of sources)
      rows.push([who, s.id, manaName(s, actor), s.events.length, s.amount, s.waste, ...none(9),
        kindLabel(manaKind(s.id)), head('已记录回蓝', 'Logged gain'), '', related(s),
        s.events.filter((e) => e.periodic).length, s.uses ?? '',
        s.events.filter((e) => !e.amount && e.waste).length, s.talent?.rank ?? ''])
    for (const b of buffs)
      rows.push([who, b.id, manaName(b, actor), ...none(3), b.triggers, +b.seconds.toFixed(1), +b.incomplete,
        b.observed?.total, b.estimate?.[0], b.estimate?.[1], b.observed && +b.observed.seconds.toFixed(3), '', b.observed?.rest,
        kindLabel(manaKind(b.id)), head('增益', 'Buff'), '', related(b), ...none(3), b.talent?.rank ?? ''])
    for (const g of gear)
      rows.push([who, '', manaGearName(g, en), ...none(12), kindLabel(g.set ? 'set' : 'gear'),
        head('开战装备', 'At pull'), g.mp5, g.set?.id ?? g.id, ...none(4)])
    for (const m of mechanisms)
      rows.push([who, m.id ?? '', evidenceName(m), m.times?.length ?? '', ...none(11),
        kindLabel(m.kind), evidenceStatus(m), '', m.talent?.spell ?? m.set?.id ?? m.gear ?? m.enchant ?? '',
        ...none(3), m.talent?.rank ?? ''])
    if (observed)
      rows.push([who, '', head('整场战斗', 'Whole fight'), ...none(9), +observed.seconds.toFixed(3), observed.total, observed.rest, ...none(8)])
  }
  return rows
}

// One fight, explicit user paste, no unit IDs, raw log lines, paths or Lua.
// The addon accepts only this bounded, versioned data format. No truncation.
const field = (s: string) => [...s.replace(/[;,|\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()]
  .slice(0, 60).join('') || '—'
export function manaTransfer(f: Fight, r: Roster, report: ManaReport, demo = false) {
  // FLM1 represents only logged sources and buff windows.
  const members = report.members.filter((row) => row.sources.length || row.buffs.length)
  if (!report.tracked || !members.length || members.length > 40) return
  const output = [
    ['FLM1', field(t(fightName(f))), f.started.slice(11, 19), Math.floor(f.duration), demo ? 1 : 0, members.length].join(','),
  ]
  for (const { actor, sources, buffs } of members) {
    if (sources.length + buffs.length > 80) return
    output.push(['P', field(r.name(actor.id)), actor.spec ?? 0, sources.length + buffs.length].join(','))
    for (const source of sources)
      output.push(['S', source.id, field(manaName(source, actor)), source.amount, source.waste, source.events.length].join(','))
    for (const buff of buffs) {
      // The addon takes no estimate for a buff with a cut window.
      const [low, high] = (!buff.incomplete && buff.estimate) || ['-', '-']
      output.push(['B', buff.id, field(manaName(buff, actor)), buff.seconds.toFixed(1), buff.triggers,
        buff.incomplete ? 1 : 0, low, high].join(','))
    }
  }
  const payload = output.join(';') + ';END'
  if (new TextEncoder().encode(payload).length <= 32000) return payload
}
