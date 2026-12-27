import { abilityName } from './abilityNames.ts'
import { fightName, type Roster } from './analysis.ts'
import { picture, spellIcon, spellPicture } from './art.ts'
import { spansFor } from './auras.ts'
import { covered, type Span } from './insights.ts'
import { enchantName, gearReport, item, itemName } from './loadout.ts'
import { gearFacts } from './lootDetails.ts'
import { currentLocale, language, t } from './locale.ts'
import { manaSeries, secondsAlive, type ManaPoint } from './manaCurve.ts'
import { manaTerms, type ManaTerm } from './manaTerms.ts'
import type { Actor, Fight, ManaGain } from './model.ts'
import { deathTimeline, type Down } from './scene.ts'
import { isManaItem, supplyName } from './supplyCatalog.ts'

export type ManaSource = {
  id: number
  name: string
  amount: number
  waste: number
  events: ManaGain[]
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
  gear: { id: number; slot: number; mp5: number; icon: string; enchant?: number; temp?: number }[]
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

// A proc is evidence of the spell, not of a specific loadout. Several sets
// share Sudden Insight. Thresholds below are for the Forever item set IDs.
const sets = new Map([
  [1675, 4], [1671, 4], [1667, 4], [1669, 4], [182, 5], [181, 5], [185, 5], [186, 5], [1674, 6],
])
const terms = new Map<number, [string, string, string?]>([
  [450554, ['刹那洞见', 'Sudden Insight', '迅速洞察']],
  [1317007, ['圣光连祷', 'Litany of Light']],
  [23684, ['蓝龙光环', 'Aura of the Blue Dragon']],
  [29166, ['激活', 'Innervate', '啟動']],
  [12051, ['唤醒', 'Evocation']],
  [15604, ['复苏之风', 'Second Wind']],
  [25894, ['强效智慧祝福', 'Greater Blessing of Wisdom']],
  [25918, ['强效智慧祝福', 'Greater Blessing of Wisdom']],
  [19742, ['智慧祝福', 'Blessing of Wisdom']],
  [19850, ['智慧祝福', 'Blessing of Wisdom']],
  [19852, ['智慧祝福', 'Blessing of Wisdom']],
  [19853, ['智慧祝福', 'Blessing of Wisdom']],
  [19854, ['智慧祝福', 'Blessing of Wisdom']],
  [25290, ['智慧祝福', 'Blessing of Wisdom']],
  [5677, ['法力之泉', 'Mana Spring']],
  [10491, ['法力之泉', 'Mana Spring']],
  [10493, ['法力之泉', 'Mana Spring']],
  [10494, ['法力之泉', 'Mana Spring']],
  [16190, ['法力之潮', 'Mana Tide']],
  [16191, ['法力之潮', 'Mana Tide']],
  [17354, ['法力之潮', 'Mana Tide']],
  [17359, ['法力之潮', 'Mana Tide']],
  [1325257, ['法力之潮', 'Mana Tide']],
  [20186, ['智慧审判', 'Judgement of Wisdom']],
  [20352, ['智慧审判', 'Judgement of Wisdom']],
  [20353, ['智慧审判', 'Judgement of Wisdom']],
  [20354, ['智慧审判', 'Judgement of Wisdom']],
  [20355, ['智慧审判', 'Judgement of Wisdom']],
  [31818, ['生命分流', 'Life Tap']],
  [408510, ['水之护盾', 'Water Shield']],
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
  return isManaItem(id) ? t(supplyName(id, en)) : label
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

const extraGearMp5 = new Map<number, number>([
  [22632, 11],
  [271903, 5],
  [272061, 5],
  [271905, 3],
  [272059, 3],
])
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
  return (actor.gear ?? []).flatMap(({ id, enchant, temp }, slot) => {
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
}

export function manaGearName({ id, slot, enchant, temp }: ManaMember['gear'][number], en: boolean) {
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
// Rank effects in the bundled Forever talent tips. Reverence has two ranks.
const meditation = new Map([
  [105843, [17, 33, 50]], [104920, [17, 33, 50]], [105803, [17, 33, 50]],
  [104734, [17, 33, 50]], [104963, [25, 50]], [110871, [15, 30]],
])
const mageArmor = new Set([6117, 22782, 22783])
const blue = new Set([23684, 23688, 1213421, 1213422])
const regen = new Set([...blue, 29166, 12051])
const duration = (id: number) => id === 29166 ? 20 : blue.has(id) ? 15 : 8
/** The windows with both ends. Only they say what happened while the buff was up. */
const whole = (buff: RegenWindow) => buff.spans.filter((s) => !s.cut)
function estimate(actor: Actor, buff: RegenWindow, other: Span[]): [number, number] | undefined {
  const spirit = actor.attributes?.spirit
  const spans = whole(buff)
  // 23684 is the +150 Spirit proc. A same-name passive or the casting
  // regeneration variants 1213421/1213422 must never get that estimate.
  if (!spirit || spirit <= 0 || !spans.length || (buff.id !== 29166 && buff.id !== 23684)) return
  // No clean baseline with a temporary Spirit buff already up at the pull,
  // or when a known multiplier overlaps this interval.
  if (actor.opening?.some((a) => blue.has(a.spell) || a.spell === 1299796)) return
  if (spans.some((s) => other.some((p) =>
    p.begin.spellId !== buff.id && s.first < p.last && p.first < s.last))) return
  let casting = 0
  for (const talent of actor.talents ?? []) {
    const pct = meditation.get(talent.node)?.[talent.rank - 1]
    if (pct) casting = Math.max(casting, pct / 100)
  }
  if (actor.opening?.some((a) => mageArmor.has(a.spell))) casting += 0.3
  if (gearReport(actor)?.sets.some((s) => s.id === 490 && s.count >= 3)) casting += 0.15
  if (actor.spec === 1489 && actor.gear?.some((item) => item.id === 249398)) casting += .08
  casting = Math.min(1, casting)
  const seconds = covered(spans)
  if (buff.id === 29166) {
    const baseline = spiritRate(spirit) * seconds
    return [Math.round(4 * baseline), Math.round((5 - casting) * baseline)]
  }
  const extra = (spiritRate(spirit + 150) - spiritRate(spirit)) * seconds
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
    if (!team.has(dst) || span.aura !== 'buff' || !spellId || !(regen.has(spellId) || spellId === 1299796)) continue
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
      if (!regen.has(id)) {
        capped.push(span)
        continue
      }
      const b = groups.get(id) ?? {
        id, name: span.begin.spell, seconds: 0, triggers: 0, incomplete: false, spans: [] as BuffWindow[],
      }
      const refreshes = span.updates || 0
      if (!span.missingStart) b.triggers += 1 + refreshes
      else if (refreshes) b.triggers += refreshes
      const count = span.missingStart ? Math.max(1, refreshes + 1) : 1 + refreshes
      const max = duration(id) * count
      const cut = span.missingStart || span.missingEnd || span.last - span.first > max + .5
      b.incomplete ||= cut
      // A missing removal is not evidence of a buff lasting the whole raid.
      const first = span.missingStart ? Math.max(span.first, span.last - max) : span.first
      const bounded = { ...span, cut, first, last: cut ? Math.min(span.last, first + max) : span.last }
      b.spans.push(bounded)
      capped.push(bounded)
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
  for (const event of f.mana ?? []) {
    if ((recipient && event.dst !== recipient) || event.t < 0 || event.t > f.duration) continue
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
      actor, amount: 0, waste: 0, sources: [], buffs: [], gear: f.mana ? manaGear(actor) : [],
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
    for (const [id, row] of team) measureRises(f, row, deaths.get(id) ?? [], gains.get(id)!)
  }
  // A pull with only spending still has a useful mana trace.
  const members = [...team.values()].filter((m) => m.sources.length || m.buffs.length || m.low || m.gear.length).sort(byAmount)
  return { members, sources: [...sources.values()].sort(byAmount), amount, waste, tracked: !!f.mana }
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
  ]
  const rows: (string | number | undefined)[][] = [columns]
  const none = (n: number) => Array(n).fill('')
  for (const { actor, sources, buffs, observed } of report.members) {
    const who = r.name(actor.id)
    for (const s of sources)
      rows.push([who, s.id, manaName(s, actor), s.events.length, s.amount, s.waste, ...none(9)])
    for (const b of buffs)
      rows.push([who, b.id, manaName(b), ...none(3), b.triggers, +b.seconds.toFixed(1), +b.incomplete,
        b.observed?.total, b.estimate?.[0], b.estimate?.[1], b.observed && +b.observed.seconds.toFixed(3), '', b.observed?.rest])
    if (observed)
      rows.push([who, '', head('整场战斗', 'Whole fight'), ...none(9), +observed.seconds.toFixed(3), observed.total, observed.rest])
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
      output.push(['B', buff.id, field(manaName(buff)), buff.seconds.toFixed(1), buff.triggers,
        buff.incomplete ? 1 : 0, low, high].join(','))
    }
  }
  const payload = output.join(';') + ';END'
  if (new TextEncoder().encode(payload).length <= 32000) return payload
}
