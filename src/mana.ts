import { abilityName } from './abilityNames.ts'
import { fightName, type Roster } from './analysis.ts'
import { picture, spellIcon, spellPicture } from './art.ts'
import { spansFor } from './auras.ts'
import { covered, type Span } from './insights.ts'
import { gearReport, item, itemName } from './loadout.ts'
import { gearFacts } from './lootDetails.ts'
import { currentLocale, language, t } from './locale.ts'
import type { Actor, Fight, ManaGain } from './model.ts'
import { supplyInfo, supplyName } from './supplyCatalog.ts'

export type ManaSource = {
  id: number
  name: string
  amount: number
  waste: number
  events: ManaGain[]
}
/** Comparable snapshots, independent of logged gains and Spirit models. */
export type ManaObservation = {
  rise: number
  unattributed: number
  seconds: number
}
export type RegenWindow = {
  id: number
  name: string
  spans: Span[]
  seconds: number
  incomplete: boolean
  triggers: number
  /** Positive changes between comparable snapshots inside the buff, all sources. */
  observed?: ManaObservation
  /** Modelled additional Spirit regeneration before caps, never part of the ranking. */
  estimate?: [number, number]
}
export type ManaMember = {
  actor: Actor
  amount: number
  waste: number
  sources: ManaSource[]
  buffs: RegenWindow[]
  gear: { id: number; slot: number; mp5: number; icon: string }[]
  observed?: ManaObservation
}
export type ManaReport = {
  members: ManaMember[]
  sources: ManaSource[]
  amount: number
  waste: number
  tracked: boolean
}

// A proc is evidence of the spell, not of a specific loadout. Several sets
// share Sudden Insight. Thresholds below are for the Forever item set IDs.
const sets = new Map([
  [1675, 4], [1671, 4], [182, 5], [181, 5], [186, 5], [1674, 6],
])
const terms = new Map<number, [string, string, string?]>([
  [450554, ['刹那洞见', 'Sudden Insight', '迅速洞察']],
  [1317007, ['圣光连祷', 'Litany of Light']],
  [23684, ['蓝龙光环', 'Aura of the Blue Dragon']],
  [29166, ['激活', 'Innervate', '啟動']],
  [12051, ['唤醒', 'Evocation']],
  [15604, ['复苏之风', 'Second Wind']],
  [18385, ['大法师之袍', 'Robe of the Archmage']],
  [25894, ['强效智慧祝福', 'Greater Blessing of Wisdom']],
  [19854, ['智慧祝福', 'Blessing of Wisdom']],
  [10494, ['法力之泉', 'Mana Spring']],
  [1325257, ['法力之潮', 'Mana Tide']],
  [20353, ['智慧审判', 'Judgement of Wisdom']],
  [31818, ['生命分流', 'Life Tap']],
])
export function manaName(source: Pick<ManaSource, 'id' | 'name'>, actor?: Actor) {
  const { id, name } = source
  const en = language()
  const term = terms.get(id)
  const label = term
    ? en ? term[1] : currentLocale() === 'zh-TW' && term[2] ? term[2] : t(term[0])
    : abilityName(name, id)
  if (id === 450554 && actor) {
    const matches = gearReport(actor)?.sets.filter((s) => s.count >= (sets.get(s.id) ?? Infinity))
    if (matches?.length === 1) {
      const set = matches[0]
      const count = sets.get(set.id)!
      return label + ' · ' + (en ? set.en + ' ' + count + 'pc' : t(set.zh + ' ' + count + ' 件'))
    }
  }
  const info = supplyInfo(id)
  if (info && ['mana', 'rune', 'gem', 'both'].includes(info[0])) return t(supplyName(id, en))
  return label
}

// Use the inventory art for identifiable items. Life Tap's energize event
// shares a texture with Judgement, so prefer the familiar cast artwork.
const sourceItems = new Map([[18385, 14152], [15604, 11819], [23684, 19288]])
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

/** Only the unconditional MP5 stat on gear at pull time. Conditional
 * procs, Spirit and elapsed time cannot establish an amount received. */
export function manaGear(actor: Actor): ManaMember['gear'] {
  return (actor.gear ?? []).flatMap(({ id }, slot) => {
    const mp5 = id && gearFacts(id)?.stats?.[43]
    return mp5 && mp5 > 0 ? [{ id, slot, mp5, icon: item(id)?.icon ?? '' }] : []
  })
}

export function manaGearName({ id, slot }: ManaMember['gear'][number], en: boolean) {
  const type = slot === 12 || slot === 13 ? (en ? 'Trinket' : t('饰品'))
    : slot === 15 ? (en ? 'Main hand' : t('主手'))
    : slot === 16 ? (en ? 'Off hand' : t('副手'))
    : slot === 17 ? (en ? 'Ranged' : t('远程')) : ''
  return (type && type + ' · ') + itemName(id, en)
}

// Verified Forever Spirit curve. Show a range for casting vs idle time, not
// fabricated ticks. A passive boost can coexist with direct energize events.
const spiritRate = (spirit: number) => Math.min(spirit / 4, 6.25 + spirit / 8)
// Rank effects in the bundled Forever talent tips. Reverence has two ranks.
const meditation = new Map([
  [105843, [17, 33, 50]], [104920, [17, 33, 50]], [105803, [17, 33, 50]],
  [104734, [17, 33, 50]], [104963, [25, 50]], [110871, [15, 30]],
])
const blue = new Set([23684, 23688, 1213421, 1213422])
const regen = new Set([...blue, 29166, 12051])
const duration = (id: number) => id === 29166 ? 20 : blue.has(id) ? 15 : 8
function estimate(actor: Actor, buff: RegenWindow, other: Span[]): [number, number] | undefined {
  const spirit = actor.attributes?.spirit
  // 23684 is the +150 Spirit proc. A same-name passive or the casting
  // regeneration variants 1213421/1213422 must never get that estimate.
  if (!spirit || spirit <= 0 || buff.incomplete || (buff.id !== 29166 && buff.id !== 23684)) return
  // No clean baseline with a temporary Spirit buff already up at the pull,
  // or when a known multiplier overlaps this interval.
  if (actor.opening?.some((a) => blue.has(a.spell) || a.spell === 1299796)) return
  if (buff.spans.some((s) => other.some((p) =>
    p.begin.spellId !== buff.id && s.first < p.last && p.first < s.last))) return
  let casting = 0
  for (const talent of actor.talents ?? []) {
    const pct = meditation.get(talent.node)?.[talent.rank - 1]
    if (pct) casting = Math.max(casting, pct / 100)
  }
  if (actor.spec === 1489 && actor.gear?.some((item) => item.id === 249398)) casting += .08
  const seconds = buff.seconds
  if (buff.id === 29166) {
    const baseline = spiritRate(spirit) * seconds
    return [Math.round(4 * baseline), Math.round((5 - casting) * baseline)]
  }
  const extra = (spiritRate(spirit + 150) - spiritRate(spirit)) * seconds
  return [Math.round(casting * extra), Math.round(extra)]
}
function measureRises(row: ManaMember, duration: number, deaths: number[], gains: ManaGain[]) {
  const { samples } = row.actor
  if (samples.length < 2) return
  const windows = row.buffs.filter((b) => !b.incomplete).map((buff) => ({ buff, next: 0, stop: -1 }))
  let death = 0, gain = 0
  // The parser keeps the last snapshot at each timestamp. Each accepted
  // gain can explain a rise in exactly one (previous, current] interval.
  // A debit can mask a gain. Only deduct up to the rise in that same
  // interval, never carry the difference over to a later tick.
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i]
    if (a.t < 0 || b.t > duration || !(a.t < b.t)) continue
    while (death < deaths.length && deaths[death] < a.t) death++
    if (deaths[death] <= b.t || !(a.hp > 0 && b.hp > 0) ||
        a.resource !== 0 || b.resource !== 0 || !a.cap || !Number.isFinite(a.cap) || a.cap !== b.cap ||
        a.power == null || b.power == null || !(a.power >= 0 && b.power >= 0) ||
        a.power > a.cap || b.power > a.cap) continue
    while (gain < gains.length && gains[gain].t <= a.t) gain++
    let logged = 0
    while (gain < gains.length && gains[gain].t <= b.t) logged += gains[gain++].amount
    const rise = Math.max(0, b.power - a.power)
    const other = Math.max(0, rise - logged)
    const add = (target: ManaMember | RegenWindow) => {
      const seen = target.observed ??= { rise: 0, unattributed: 0, seconds: 0 }
      seen.rise += rise
      seen.unattributed += other
      seen.seconds += b.t - a.t
    }
    add(row)
    for (const w of windows) {
      const spans = w.buff.spans
      while (w.next < spans.length && spans[w.next].first <= a.t)
        w.stop = Math.max(w.stop, spans[w.next++].last)
      if (b.t < w.stop) add(w.buff)
    }
  }
}
function regenWindows(f: Fight, team: Map<string, ManaMember>, gains: Map<string, ManaGain[]>) {
  const observed = new Map<string, Span[]>()
  for (const span of spansFor(f)) {
    const { dst, spellId } = span.begin
    if (!team.has(dst) || span.aura !== 'buff' || !spellId || !(regen.has(spellId) || spellId === 1299796)) continue
    const list = observed.get(dst) ?? []
    list.push(span)
    observed.set(dst, list)
  }
  const deaths = new Map<string, number[]>()
  for (const event of f.events) {
    if (event.kind !== 'death' || !team.has(event.dst)) continue
    const times = deaths.get(event.dst) ?? []
    times.push(event.t)
    deaths.set(event.dst, times)
  }
  for (const [who, spans] of observed) {
    const row = team.get(who)!
    const groups = new Map<number, RegenWindow>()
    for (const span of spans) {
      const id = span.begin.spellId!
      if (!regen.has(id)) continue
      const b = groups.get(id) ?? {
        id, name: span.begin.spell, seconds: 0, triggers: 0, incomplete: false, spans: [] as Span[],
      }
      if (!span.missingStart) b.triggers++
      const max = duration(id)
      const uncertain = span.missingStart || span.missingEnd || span.last - span.first > max + .5
      b.incomplete ||= uncertain
      // A missing removal is not evidence of a buff lasting the whole raid.
      const first = span.missingStart ? Math.max(span.first, span.last - max) : span.first
      b.spans.push({ ...span, first, last: uncertain ? Math.min(span.last, first + max) : span.last })
      groups.set(id, b)
    }
    for (const b of groups.values()) {
      b.spans.sort((a, c) => a.first - c.first)
      b.seconds = covered(b.spans)
      if (!row.sources.some((s) => s.id === b.id)) b.estimate = estimate(row.actor, b, spans)
      row.buffs.push(b)
    }
  }
  for (const [who, row] of team) measureRises(row, f.duration, deaths.get(who) ?? [], gains.get(who) ?? [])
}
const byAmount = (a: { amount: number; waste: number }, b: { amount: number; waste: number }) =>
  b.amount - a.amount || b.waste - a.waste
function collect(map: Map<number, ManaSource>, event: ManaGain) {
  const source = map.get(event.spellId) ?? {
    id: event.spellId, name: event.spell, amount: 0, waste: 0, events: [] as ManaGain[],
  }
  source.amount += event.amount
  source.waste += event.waste
  source.events.push(event)
  map.set(event.spellId, source)
}
export function manaReport(f: Fight): ManaReport {
  const team = new Map<string, ManaMember>()
  const sources = new Map<number, ManaSource>()
  const personal = new Map<string, Map<number, ManaSource>>()
  const gains = new Map<string, ManaGain[]>()
  const items = new Set<string>()
  let amount = 0, waste = 0
  for (const actor of f.actors) if (actor.kind === 'player') {
    team.set(actor.id, { actor, amount: 0, waste: 0, sources: [], buffs: [], gear: f.mana ? manaGear(actor) : [] })
    personal.set(actor.id, new Map())
    gains.set(actor.id, [])
  }
  for (const event of f.mana ?? []) {
    const row = team.get(event.dst)
    if (!row || event.t < 0 || event.t > f.duration) continue
    // A potion can be logged twice at the same instant. Different hits can
    // legitimately proc the same passive twice in one millisecond.
    const kind = supplyInfo(event.spellId)?.[0]
    if (kind && ['mana', 'rune', 'gem', 'both'].includes(kind) && !event.periodic &&
        (!event.src || event.src === event.dst)) {
      const key = [event.dst, event.t, event.spellId].join('|')
      if (items.has(key)) continue
      items.add(key)
    }
    amount += event.amount
    waste += event.waste
    row.amount += event.amount
    row.waste += event.waste
    collect(sources, event)
    collect(personal.get(event.dst)!, event)
    gains.get(event.dst)!.push(event)
  }
  for (const [id, row] of team) row.sources = [...personal.get(id)!.values()].sort(byAmount)
  if (f.mana) regenWindows(f, team, gains)
  const members = [...team.values()].filter((m) => m.sources.length || m.buffs.length || m.observed?.rise || m.gear.length).sort(byAmount)
  return { members, sources: [...sources.values()].sort(byAmount), amount, waste, tracked: !!f.mana }
}

/** Filter the ranking by spell while preserving the full detail for each player. */
export function manaRanking(report: ManaReport, spell = 0) {
  return report.members.flatMap((member) => {
    const source = spell ? member.sources.find((s) => s.id === spell) : member
    return source ? [{ member, amount: source.amount, waste: source.waste }] : []
  }).sort(byAmount)
}

/** Snapshot summaries have their own columns. Never put them in Gained. */
export function manaTable(r: Roster, report: ManaReport) {
  const header = language()
    ? ['Player', 'Spell ID', 'Source', 'Gains', 'Gained', 'Overflow', 'Buff starts', 'Uptime (s)', 'Incomplete', 'Estimated min', 'Estimated max', 'Sampled (s)', 'Mana rises', 'Unattributed rises']
    : ['成员', '技能 ID', '来源', '回蓝次数', '实际回蓝', '溢出', '增益次数', '持续秒数', '记录不全', '估算下限', '估算上限', '采样秒数', '蓝条回升', '其中未归因'].map((s) => t(s))
  const rows: (string | number | undefined)[][] = [header]
  const samples = (o?: ManaObservation) => o ? [+o.seconds.toFixed(3), o.rise, +o.unattributed.toFixed(4)] : ['', '', '']
  for (const { actor, sources, buffs, observed } of report.members) {
    const who = r.name(actor.id)
    for (const s of sources)
      rows.push([who, s.id, manaName(s, actor), s.events.length, s.amount, s.waste, '', '', '', '', '', ...samples()])
    for (const b of buffs)
      rows.push([who, b.id, manaName(b), '', '', '', b.triggers, +b.seconds.toFixed(1), +b.incomplete, b.estimate?.[0], b.estimate?.[1], ...samples(b.observed)])
    if (observed)
      rows.push([who, '', language() ? 'Whole fight' : t('整场战斗'), '', '', '', '', '', '', '', '', ...samples(observed)])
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
    ['FLM1', field(t(fightName(f))), f.started.slice(11, 19), Math.round(f.duration), demo ? 1 : 0, members.length].join(','),
  ]
  for (const { actor, sources, buffs } of members) {
    if (sources.length + buffs.length > 80) return
    output.push(['P', field(r.name(actor.id)), actor.spec ?? 0, sources.length + buffs.length].join(','))
    for (const source of sources)
      output.push(['S', source.id, field(manaName(source, actor)), source.amount, source.waste, source.events.length].join(','))
    for (const buff of buffs)
      output.push(['B', buff.id, field(manaName(buff)), buff.seconds.toFixed(1), buff.triggers,
        buff.incomplete ? 1 : 0, buff.estimate?.[0] ?? '-', buff.estimate?.[1] ?? '-'].join(','))
  }
  const payload = output.join(';') + ';END'
  if (new TextEncoder().encode(payload).length <= 32000) return payload
}
