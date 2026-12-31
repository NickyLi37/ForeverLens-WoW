import type { Fight, LogEvent } from './model.ts'
import { isMelee } from './abilityNames.ts'
import { atOrBefore, type Roster } from './analysis.ts'
import { spansFor } from './auras.ts'
import { measureEvents, type Range } from './playerStats.ts'
import { supplyInfo } from './supplyCatalog.ts'
import { teamSupplies } from './supplies.ts'

/**
 * What a member can do to stay alive: one list for all nine classes and for every page. Seconds
 * on the body by the spell that casts it, or the seconds and the aura when that has a number of
 * its own. 0 leaves nothing on the body.
 *
 * From the client's tables, build 1.60.1.71619 (SkillLineAbility, SpellEffect, SpellDuration): an
 * ability of the class with a cooldown or a short duration that absorbs damage, makes immune,
 * lowers the damage taken, adds block, dodge, parry or health, heals the caster at once, or takes
 * him out of the fight. Attacks that also heal or add dodge are left out, and so are the ways to
 * lower threat. Abilities of the Season of Discovery that are still in the tables but in no
 * talent tree are left out too. Shamans have none.
 */
const abilities: Record<number, number | [seconds: number, aura: number]>[] = [
  // Warrior: Shield Wall, Last Stand, Shield Block
  { 871: 12, 12975: [20, 12976], 2565: 7 },
  // Paladin: Divine Protection, Divine Shield, Blessing of Protection
  { 498: 6, 5573: 8, 642: 10, 1020: 12, 1022: 6, 5599: 8, 10278: 10 },
  // Templar's Bulwark, Holy Shield, Blessing of Sacrifice, Lay on Hands
  { 1311015: 8, 20925: 10, 20927: 10, 20928: 10, 1239570: 10, 6940: 30, 20729: 30 },
  { 633: 0, 2800: 0, 10310: 0 },
  // Hunter: Deterrence, Feign Death
  { 19263: 10, 5384: 0 },
  // Rogue: Evasion, Vanish
  { 5277: 15, 1856: 0, 1857: 0 },
  // Priest: Power Word: Shield, Elune's Grace, Desperate Prayer, the shield of Contingency Plan
  { 17: 30, 592: 30, 600: 30, 3747: 30, 6065: 30, 6066: 30 },
  { 10898: 30, 10899: 30, 10900: 30, 10901: 30, 2651: 15 },
  { 13908: 0, 19236: 0, 19238: 0, 19240: 0, 19241: 0, 19242: 0, 19243: 0 },
  { 1277463: 15, 1277464: 15, 1277465: 15, 1277466: 15, 1277467: 15 },
  // Mage: Ice Block, Ice Barrier, Mana Shield, Fire Ward, Frost Ward
  { 11958: 10, 11426: 60, 13031: 60, 13032: 60, 13033: 60 },
  { 1463: 60, 8494: 60, 8495: 60, 10191: 60, 10192: 60, 10193: 60 },
  { 543: 30, 8457: 30, 8458: 30, 10223: 30, 10225: 30 },
  { 6143: 30, 8461: 30, 8462: 30, 10177: 30, 28609: 30 },
  // Warlock: Shadow Ward, the Voidwalker's Sacrifice
  { 6229: 30, 11739: 30, 11740: 30, 28610: 30 },
  { 7812: 30, 19438: 30, 19440: 30, 19441: 30, 19442: 30, 19443: 30 },
  // Druid: Barkskin, Frenzied Regeneration
  { 22812: 15, 22842: 10 },
  // Races: Stoneform, Shatter Curse
  { 20594: 8, 1299026: 8 },
  // Worn items with a use: absorb, armour, block, dodge or health
  { 10618: 120, 12561: 60, 13234: 600, 21956: 10, 23506: 20, 23780: 20, 23991: 15, 25746: 15 },
  { 25747: 15, 25750: 15, 28778: 20, 29506: 20 },
  { 1287842: 15, 1291097: 15, 1291105: 15, 1293820: 20, 1315844: 15 },
  // The ones that heal at once: a belt, gloves, a lantern, the Recombobulators
  { 9163: 0, 10577: 0, 14053: 0, 18805: 0, 23064: 0 },
  // From the bag: the Deflectors, Juju Escape, Frozen Rune
  { 4057: 60, 4077: 60, 16321: 10, 29432: 3600 },
  // Potions: resistance, Stoneshield, the protection potions, and what makes immune: Limited
  // Invulnerability, Light of Elune, Petrification
  { 2380: 180, 11364: 180, 4941: 90, 17540: 120, 3169: 6, 6724: 10, 17624: 60 },
  { 7233: 120, 7239: 120, 7242: 120, 7245: 120, 7254: 120 },
  { 17543: 120, 17544: 120, 17545: 120, 17546: 120, 17548: 120, 17549: 120 },
]
/** What heals at once but is no potion: roots, a tea and a tonic. */
const roots = new Set([15700, 15701, 18832, 19199, 1295688])
/** These put the drinker to sleep. They are taken for the mana. */
const sleep = new Set([15822, 24360])

const seconds = new Map<number, number>()
const casts = new Set<number>()
for (const group of abilities)
  for (const [key, value] of Object.entries(group)) {
    casts.add(Number(key))
    const [length, aura] = Array.isArray(value) ? value : [value, Number(key)]
    if (length) seconds.set(aura, length)
  }
/** The effect on the body is one of the list. */
export const protects = (id?: number) => id !== undefined && seconds.has(id)
/** Healthstones and what heals at once from the bag. Everything else in the bag is in the list. */
const heals = (id: number) =>
  roots.has(id) ||
  (['stone', 'health', 'both'].includes(supplyInfo(id)?.[0] ?? '') && !sleep.has(id))

export type Use = { id: number; name: string; t: number }
const kept = new WeakMap<Fight, Map<string, Use[]>>()
/** Everything each member used on himself in this fight, in order: a healthstone, a healing or
 * protection potion, or an ability of the list. */
export function selfRescues(f: Fight): Map<string, Use[]> {
  const known = kept.get(f)
  if (known) return known
  const players = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  const uses = new Map<string, Use[]>()
  const add = (who: string, use: Use) => {
    const list = uses.get(who)
    if (list) list.push(use)
    else uses.set(who, [use])
  }
  for (const e of f.events)
    if (
      e.kind === 'cast' &&
      e.spellId &&
      casts.has(e.spellId) &&
      !supplyInfo(e.spellId) &&
      players.has(e.src) &&
      (!e.dst || e.dst === e.src)
    )
      add(e.src, { id: e.spellId, name: e.spell, t: e.t })
  for (const { uses: items } of teamSupplies(f))
    for (const { who, id, t } of items)
      if (t >= 0 && (heals(id) || casts.has(id))) add(who, { id, name: supplyInfo(id)![1], t })
  for (const list of uses.values()) list.sort((a, b) => a.t - b.t)
  kept.set(f, uses)
  return uses
}

export type Shelter = {
  id: number
  name: string
  src: string
  /** Seconds that were left. Unknown when the start is not in the log or a talent makes it longer. */
  left?: number
}
/**
 * The effects of the list on a member at a moment. An absorb that gave out with the hit of this
 * moment is over: damage only comes through when nothing is left of it. The log takes the others
 * off a dying member together with the last hit, some milliseconds before it writes the death.
 */
export function sheltered(f: Fight, who: string, at: number): Shelter[] {
  const slack = 0.02
  /** The events on this member with one spell, between two moments. */
  const landed = (from: number, to: number, id?: number) => {
    const list: LogEvent[] = []
    for (let i = atOrBefore(f.events, to); i >= 0 && f.events[i].t >= from; i--)
      if (f.events[i].dst === who && f.events[i].spellId === id) list.push(f.events[i])
    return list
  }
  const found: Shelter[] = []
  for (const s of spansFor(f)) {
    const { spellId: id, spell: name, src, dst } = s.begin
    if (s.first > at) break
    if (dst !== who || !protects(id) || s.aura !== 'buff' || s.last < at - slack) continue
    const end = s.finish && s.last <= at + slack && s.last
    if (end && landed(end - slack, end + slack, id).some((e) => e.kind === 'absorb')) continue
    // The latest first: the last time it was put on again counts.
    const again = landed(s.first, at, id).find(
      (e) => e.kind === 'buff' && e.src === src && !e.stackDown,
    )
    const since = again?.t ?? (s.missingStart ? undefined : s.first)
    const left = since === undefined ? 0 : seconds.get(id!)! - (at - since)
    found.push({
      id: id!,
      name: supplyInfo(id)?.[1] ?? name,
      src,
      ...(left > 0 ? { left } : {}),
    })
  }
  return found
}

/** How long before a death the page looks for a way out that the member took. SelfRescue.tsx says
 * the number in words. */
export const rescueSeconds = 10
export type Rescue = {
  /** Used in the last ten seconds, but not before an earlier death. The latest comes first. */
  used: (Use & { before: number })[]
  /** Still on the body at the last hit, whoever cast it. The one that ends first comes first. */
  active: Shelter[]
  /** How often each was used in this fight up to the death. */
  uses: { id: number; name: string; count: number }[]
}
/** What stood between a member and this death, as far as the log shows it. It cannot show what
 * was on cooldown, so nothing here says that something was missed. */
export function rescue(f: Fight, death: LogEvent): Rescue {
  const { dst: who, t } = death
  const mine = (selfRescues(f).get(who) ?? []).filter((u) => u.t <= t)
  let from = t - rescueSeconds
  let last: number | undefined
  for (let i = f.events.lastIndexOf(death) - 1; i >= 0 && f.events[i].t >= from; i--) {
    const e = f.events[i]
    if (e.dst !== who) continue
    if (e.kind === 'death') from = e.t
    else if (e.kind === 'damage' && e.t >= t - 1) last ??= e.t
  }
  const counts = new Map<string, Rescue['uses'][number]>()
  for (const { id, name } of mine) {
    const row = counts.get(name)
    if (row) row.count++
    else counts.set(name, { id, name, count: 1 })
  }
  return {
    used: mine
      .filter((u) => u.t >= from)
      .map((u) => ({ ...u, before: t - u.t }))
      .reverse(),
    active: sheltered(f, who, last ?? t).sort((a, b) => (a.left ?? Infinity) - (b.left ?? Infinity)),
    uses: [...counts.values()].sort((a, b) => b.count - a.count),
  }
}
/** Nothing used in the last ten seconds, and nothing of his own still on the body. */
export const unaided = ({ used, active }: Rescue, who: string) =>
  !used.length && !active.some((s) => s.src === who)

/** Tanks take the melee swings of the enemies: more than a tenth of those that landed. The export
 * without names tells them apart in the same way. */
export function tanked(f: Fight, r: Roster, id: string) {
  let swings = 0
  let faced = 0
  for (const e of f.events) {
    if (!e.taken || !isMelee(e.spellId, e.spell)) continue
    const kind = r.actors.get(e.src)?.kind
    if (kind !== 'boss' && kind !== 'enemy') continue
    faced++
    if (e.taken === id) swings++
  }
  return swings * 10 > faced
}
export const hardSeconds = 5
export type Stretch = {
  from: number
  to: number
  total: number
  /** The effects of the list that were on the member, with the seconds of the stretch they cover. */
  cover: { id: number; name: string; seconds: number }[]
}
/** The stretches of five seconds in which a member lost the most health, the hardest first. They
 * do not overlap. One starts with a hit, or ends where a harder one begins. */
export function hardest(f: Fight, r: Roster, id: string, range: Range, count = 3): Stretch[] {
  const hits = measureEvents(f, r, 'taken', id).filter(
    (e) => e.amount && e.t >= range[0] && e.t <= range[1],
  )
  const found: Stretch[] = []
  const free = (t: number) =>
    t >= range[0] &&
    found.every(({ from }) => t >= from + hardSeconds || t + hardSeconds <= from)
  while (found.length < count) {
    const starts = [...hits.map((e) => e.t), ...found.map((s) => s.from - hardSeconds)]
    let best = { from: 0, total: 0 }
    let [i, j, sum] = [0, 0, 0]
    for (const from of starts.filter(free).sort((a, b) => a - b)) {
      while (j < hits.length && hits[j].t < from + hardSeconds) sum += hits[j++].amount!
      while (i < j && hits[i].t < from) sum -= hits[i++].amount!
      if (sum > best.total) best = { from, total: sum }
    }
    const { from, total } = best
    if (!total) break
    const to = Math.min(from + hardSeconds, range[1])
    found.push({ from, to, total, cover: coverage(f, id, from, to) })
  }
  return found
}
function coverage(f: Fight, who: string, from: number, to: number) {
  const rows = new Map<string, Stretch['cover'][number] & { until: number }>()
  for (const s of spansFor(f)) {
    if (s.first >= to) break
    const { spellId: id, spell, dst } = s.begin
    if (dst !== who || !protects(id) || s.aura !== 'buff' || s.last <= from) continue
    const name = supplyInfo(id)?.[1] ?? spell
    const row = rows.get(name) ?? { id: id!, name, seconds: 0, until: from }
    const start = Math.max(row.until, s.first)
    const end = Math.min(to, s.last)
    row.seconds += Math.max(0, end - start)
    row.until = Math.max(row.until, end)
    rows.set(name, row)
  }
  return [...rows.values()]
    .filter((row) => row.seconds >= 0.1)
    .sort((a, b) => b.seconds - a.seconds)
    .map(({ until: _, ...row }) => row)
}
