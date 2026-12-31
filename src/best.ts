// PvE goals by talent tree. A finished tier item is never a boss drop.
import data from './gear/best.json' with { type: 'json' }
import trees from './gear/talents.json' with { type: 'json' }
import { catalog, encounterEntry } from './catalog.ts'
import { currentLocale, type Locale } from './locale.ts'
import { traditional } from './traditional.ts'
import { lootData, lootRow } from './lootData.ts'
import { localizedLootName, provisionalLootName } from './lootCache.ts'
import { chance, odds, percent } from './odds.ts'
import { item, slots, talentBuild } from './loadout.ts'
import type { Actor } from './model.ts'

type Pair = [string, string]
export type BestProfile = {
  id: string
  tree: number
  tab: number
  role: 'tank' | 'heal' | 'damage'
  note: Pair
  guide: string
  revision: string
  items: number[]
  prep?: number[]
  /** A second guide the list was checked against, and the date that guide carried then. */
  supplement?: string
  supplementRevision?: string
}
export type BestKind = 'drop' | 'chest' | 'token' | 'craft' | 'quest' | 'world' | 'rep' | 'vendor' | 'rare'
export type Route = {
  kind: BestKind
  title: string
  detail?: string
  encounter?: number
  drop?: number
  rate?: string
}
export const best = data as unknown as {
  phase: number
  checked: string
  sets: BestProfile[]
  horde: Record<number, number>
  tokens: Record<number, number>
  sources: Record<number, [BestKind, ...Pair]>
  /** Pieces that a quest gives: what a boss drops to start it, and what is to do then. */
  quests: Record<number, [number, ...Pair]>
}
/** What has to drop for a piece of a list: the piece, its token, or what starts its quest. */
export const dropFor = (id: number) => best.tokens[id] ?? best.quests[id]?.[0] ?? id
/** Every drop a list waits for. */
export const wantedBy = (set: BestProfile) => new Set(set.items.filter(Boolean).map(dropFor))
/** The roles as the addon counts them. */
export const roleNumber = { tank: 1, damage: 2, heal: 3 } as const
const tabs = trees as unknown as Record<number, { tabs: Pair[] }>
export const bestSlots = [0, 1, 2, 14, 4, 8, 9, 5, 6, 7, 10, 11, 12, 13, 15, 16, 17]
export const bestClasses = [...new Set(best.sets.map((set) => set.tree))]
export const bestLabel = (pair: Pair, locale: Locale) => locale === 'en' ? pair[1] : locale === 'zh-TW' ? traditional(pair[0]) : pair[0]
export function specLabel(set: BestProfile, locale: Locale) {
  if (set.id === 'druid/feral') return bestLabel(['野性 · 猫', 'Feral · Cat'], locale)
  if (set.id === 'druid/feral-tank') return bestLabel(['野性 · 熊', 'Feral · Bear'], locale)
  return bestLabel(tabs[set.tree].tabs[set.tab], locale)
}
export function bestFor(actor?: Actor) {
  const build = actor && talentBuild(actor)
  return best.sets.find((s) => s.tree === actor?.spec && s.tab === (build?.main ?? 0))
}
export function bestItems(set: BestProfile, horde: boolean, prep = false) {
  const ids = (prep && set.prep) || set.items
  return ids.map((id) => horde ? best.horde[id] ?? id : id)
}
// Client AnimationData IDs used by both the native preview and the offline rig.
export function readyStance(id: number) {
  const gear = item(id)
  if (!gear) return 25
  if (gear.kind === 202) return 29 // bow
  if (gear.kind === 203 || gear.kind === 218) return 48 // gun or crossbow
  if (gear.kind === 206 || gear.kind === 210) return 28 // polearm or staff
  return gear.type === 17 ? 27 : 26
}
export function slotLabel(index: number, locale: Locale) {
  const label = slots[bestSlots[index]]
  return bestLabel([label.zh, label.en], locale)
}
const destinations: Record<number, Pair> = {
  1084: ['黑石塔上层', 'Upper Blackrock Spire'],
  3346: ['斯坦索姆两区', 'both sides of Stratholme'],
  3349: ['塑造者之台', 'The Shaper’s Terrace'],
  3485: ['厄运之槌西区', 'Dire Maul West'],
  3490: ['厄运之槌北区贡品', 'Dire Maul Tribute'],
  3343: ['通灵学院', 'Scholomance'],
}
const owners = new Map<number, number[]>()
for (const { encounter } of catalog) {
  for (const id of lootData.bosses[encounter] ?? []) {
    const from = owners.get(id)
    if (from) from.push(encounter)
    else owners.set(id, [encounter])
  }
}
/** Only attribute a chance to the exact encounter and item actually rolled. */
export function routeFor(id: number, locale: Locale = currentLocale()): Route | undefined {
  const t = (cn: string, en: string) => bestLabel([cn, en], locale)
  const source = best.sources[id]
  if (source) {
    const [kind, cn, en] = source
    return { kind, title: t(cn, en), ...(kind === 'rare' ? { drop: id } : {}) }
  }
  const token = best.tokens[id]
  const quest = best.quests[id]
  const drop = dropFor(id)
  const from = owners.get(drop)
  const boss = from?.length === 1 && encounterEntry(from[0])
  const row = lootRow(drop)
  if (!boss || !row) return
  const encounter = boss.encounter
  const sourceKind = lootData.sources[encounter]?.[drop]
  if (sourceKind && !['chest', 'token', 'companion', 'event', 'hordeOnly'].includes(sourceKind)) return
  const chest = sourceKind === 'chest' || encounter === 3490
  const value = chance(odds.bosses[encounter], drop, !!row[6] && [2, 4].includes(row[9]))
  const title = t(boss.zone, boss.zoneEn) + ' · ' + t(boss.name, boss.nameEn)
  const name = localizedLootName(row, locale) ?? provisionalLootName(drop, locale) ?? t(row[1] || row[2], row[2])
  const destination = destinations[encounter]
  const detail = token && destination
    ? name + t(' → 海加尔山塔楼邮箱旁接任务 → ', ' → Loren Ravenlock at Hyjal tower → ') + bestLabel(destination, locale)
    : quest ? name + t(' → ' + quest[1], ' → ' + quest[2])
    : encounter === 3490 ? t('参与战斗后开启守望者的储物箱', 'Participants loot the Cache of the Wardens')
    : chest ? t('击败首领后开宝箱', 'Open the chest after the encounter') : undefined
  return {
    kind: token ? 'token' : quest ? 'quest' : chest ? 'chest' : 'drop',
    title: token && chest ? title + t(' · 宝箱', ' · Chest') : title,
    encounter, drop, detail, rate: value ? percent(value) : undefined,
  }
}

export function sourceLabel(kind: BestKind, locale: Locale) {
  const labels: Record<BestKind, Pair> = {
    drop: ['首领', 'Boss'], chest: ['宝箱', 'Chest'], token: ['凭证', 'Token'],
    craft: ['制作', 'Craft'], quest: ['任务', 'Quest'], world: ['世界', 'World'],
    rep: ['声望', 'Reputation'], vendor: ['兑换', 'Vendor'], rare: ['稀有', 'Rare'],
  }
  return bestLabel(labels[kind], locale)
}
export function routeText(route: Route, locale: Locale) {
  const t = (cn: string, en: string) => bestLabel([cn, en], locale)
  // The chance is that of the drop, which need not be the piece itself.
  const rate = route.rate && ((route.kind === 'token' ? t('凭证估算 ', 'Token est. ')
    : route.kind === 'quest' ? t('任务物品估算 ', 'Quest item est. ') : t('估算 ', 'Est. ')) + route.rate)
  return [sourceLabel(route.kind, locale), route.title, rate, route.detail].filter(Boolean).join(' · ')
}
export function bestSearch(id: number, route: Route, locale: Locale) {
  const gear = item(id)
  const row = lootRow(id)
  const tw = row && (localizedLootName(row, 'zh-TW') ?? provisionalLootName(id, 'zh-TW'))
  return ['#' + id, gear?.zh, gear?.en, tw, gear?.zh && traditional(gear.zh),
    route.drop && '#' + route.drop, routeText(route, locale)].filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
}
