import { gameIcon } from './art.ts'
import { catalog, encounterEntry, zoneArtKey } from './catalog.ts'
import { currentLocale, type Locale } from './locale.ts'
import { lootData, lootRow, zoneKinds, type LootRow, type LootSource, type ZoneKind } from './lootData.ts'
import { localizedLootName, provisionalLootName } from './lootCache.ts'
import { lootAliases } from './lootDetails.ts'
import { chance, odds, percent } from './odds.ts'

export const lootVersion = lootData.build.split('.').slice(0, 3).join('.')
export type LootItem = {
  id: number
  name: string
  /** Original English when there is no verified name in this language. */
  original?: string
  group: 'gear' | 'recipe' | 'other'
  icon: string
  quality: number
  slot: string
  level: number
  shared?: boolean
  source?: LootSource
  /** The chance per kill, ready to show. */
  rate?: string
  /** Every name that a search finds it by, with bars between them. */
  terms: string
}
type Label = [zh: string, en: string, tw: string]
const slots: Record<number, Label> = {
  1: ['头部', 'Head', '頭部'],
  2: ['颈部', 'Neck', '頸部'],
  3: ['肩部', 'Shoulder', '肩部'],
  4: ['衬衫', 'Shirt', '襯衣'],
  5: ['胸部', 'Chest', '胸部'],
  6: ['腰部', 'Waist', '腰部'],
  7: ['腿部', 'Legs', '腿部'],
  8: ['脚部', 'Feet', '腳部'],
  9: ['手腕', 'Wrist', '手腕'],
  10: ['手部', 'Hands', '手部'],
  11: ['手指', 'Finger', '手指'],
  12: ['饰品', 'Trinket', '飾品'],
  13: ['单手', 'One-hand', '單手'],
  14: ['盾牌', 'Shield', '盾牌'],
  15: ['远程', 'Ranged', '遠程'],
  16: ['背部', 'Back', '背部'],
  17: ['双手', 'Two-hand', '雙手'],
  18: ['背包', 'Bag', '背包'],
  19: ['战袍', 'Tabard', '外袍'],
  20: ['胸部', 'Chest', '胸部'],
  21: ['主手', 'Main hand', '主手'],
  22: ['副手', 'Off hand', '副手'],
  23: ['副手物品', 'Held in off-hand', '副手物品'],
  24: ['弹药', 'Ammo', '彈藥'],
  25: ['投掷', 'Thrown', '投擲'],
  26: ['远程', 'Ranged', '遠程'],
  27: ['箭袋', 'Quiver', '箭袋'],
  28: ['圣物', 'Relic', '聖物'],
}
const kinds: Record<number, Label> = {
  0: ['消耗品', 'Consumable', '消耗品'],
  1: ['容器', 'Container', '容器'],
  6: ['弹药', 'Ammo', '彈藥'],
  7: ['材料', 'Material', '材料'],
  9: ['配方', 'Recipe', '配方'],
  12: ['任务物品', 'Quest item', '任務物品'],
  13: ['钥匙', 'Key', '鑰匙'],
  15: ['杂项', 'Miscellaneous', '其他'],
}
const weapons: Record<number, Label> = {
  0: ['斧', 'Axe', '斧'], 1: ['斧', 'Axe', '斧'], 2: ['弓', 'Bow', '弓'],
  3: ['枪械', 'Gun', '槍械'], 4: ['锤', 'Mace', '錘'], 5: ['锤', 'Mace', '錘'],
  6: ['长柄武器', 'Polearm', '長柄武器'], 7: ['剑', 'Sword', '劍'], 8: ['剑', 'Sword', '劍'],
  10: ['法杖', 'Staff', '法杖'], 13: ['拳套', 'Fist weapon', '拳套'],
  15: ['匕首', 'Dagger', '匕首'], 18: ['弩', 'Crossbow', '弩'], 19: ['魔杖', 'Wand', '魔杖'],
}
const armor: Record<number, Label> = {
  1: ['布甲', 'Cloth', '布甲'], 2: ['皮甲', 'Leather', '皮甲'],
  3: ['锁甲', 'Mail', '鎖甲'], 4: ['板甲', 'Plate', '鎧甲'],
}
export function slot(row: LootRow, lang: number, source?: LootSource) {
  if (source && source !== 'chest' && source !== 'tribute' && source !== 'event'
    && source !== 'companion' && source !== 'hordeOnly' && source !== 'other') return ''
  const [, , , , , , type, , , kind, sub] = row
  if (kind === 6 && sub === 2) return ['箭', 'Arrow', '箭'][lang]
  if (kind === 6 && sub === 3) return ['子弹', 'Bullet', '子彈'][lang]
  const label = (slots[type] ?? kinds[kind])?.[lang] ?? ''
  const part = kind === 2 ? weapons[sub] : kind === 4 && type !== 16 ? armor[sub] : undefined
  if (kind === 2 && part) {
    if ([0, 1, 4, 5, 7, 8].includes(sub) && [13, 17].includes(type)) {
      return label + (lang === 1 ? ' ' : '') + part[lang]
    }
    if ([21, 22].includes(type)) return [label, part[lang]].join(' · ')
    return part[lang]
  }
  return part ? [part[lang], label].filter(Boolean).join(' · ') : label
}
// Only a visible encounter or its known variant may contribute loot.
const key = (encounter: number) => encounterEntry(encounter)?.encounter ?? 0
export const lootCount = (encounter: number) => lootData.bosses[key(encounter)]?.length ?? 0
const search = (row: LootRow) => [
  localizedLootName(row, 'zh-CN'), row[2], localizedLootName(row, 'zh-TW'),
  provisionalLootName(row[0], 'zh-CN'), provisionalLootName(row[0], 'zh-TW'), '#' + row[0], lootAliases(row[0]),
].join('|')
let shared: Set<number> | undefined
function several(id: number) {
  if (!shared) {
    shared = new Set()
    const seen = new Set<number>()
    for (const { encounter } of catalog) {
      for (const item of lootData.bosses[encounter] ?? []) {
        if (seen.has(item)) shared.add(item)
        seen.add(item)
      }
    }
  }
  return shared.has(id)
}
export function displayLoot(row: LootRow, locale: Locale, source?: LootSource): LootItem {
  const item = row[0]
  const lang = locale === 'en' ? 1 : locale === 'zh-TW' ? 2 : 0
  const name = localizedLootName(row, locale)
  const equipment = row[6] && (row[9] === 2 || row[9] === 4)
  // A recipe stays one, whoever drops it. Books teach spells.
  const pattern = row[9] === 9 && source !== 'book' && source !== 'hunterBook' && source !== 'other'
  return {
    id: item,
    name: name ?? provisionalLootName(item, locale) ?? row[2],
    original: name ? undefined : row[2],
    group: pattern ? 'recipe' : equipment || source === 'token' ? 'gear' : 'other',
    icon: gameIcon(row[8]),
    quality: row[4],
    slot: slot(row, lang, source),
    level: equipment ? row[5] : 0,
    shared: several(item),
    source,
    terms: search(row),
  }
}
/** One of the recipes that every boss of a level can drop. */
export const isShared = (item: LootItem) => item.source === 'recipe' && !!item.shared
export function bossLoot(encounter: number, locale: Locale = currentLocale()): LootItem[] {
  const id = key(encounter)
  const boss = odds.bosses[id]
  const list = (lootData.bosses[id] ?? []).map((item) =>
    displayLoot(lootRow(item)!, locale, lootData.sources[id]?.[item]))
  return list.map((loot) => {
    const p = chance(boss, loot.id, loot.level > 0)
      ?? (isShared(loot) ? boss?.pattern : undefined)
    return p ? { ...loot, rate: percent(p) } : loot
  })
}
/** Sample sizes are encounter-wide. Opened corpses can omit earlier loot. */
export function rateNote(encounter: number, en: boolean) {
  if (key(encounter) === 3490) return en
    ? 'Estimated per kill · Combat participants can open the Cache of the Wardens.'
    : '每次击杀的估算掉率 · 参与战斗后可开启守望者的储物箱'
  const boss = odds.bosses[key(encounter)]
  if (boss?.uncertain) return en
    ? 'Estimates · Conflicting or incomplete samples. Uncertain rates are omitted.'
    : '估算掉率 · 部分物品的样本不足或分布不一致，暂不标注几率。'
  if (!boss || (!boss.gear && !boss.recipe && !Object.values(boss.items ?? {}).some(Boolean))) return ''
  if (boss.rolls === undefined) {
    const hasToken = Object.values(lootData.sources[key(encounter)] ?? {}).includes('token')
    return hasToken
      ? (en
          ? 'Estimated per kill · Tokens show the chance of at least one.'
          : '每次击杀的估算掉率 · 凭证按至少掉一件计算')
      : (en ? 'Estimated per kill' : '每次击杀的估算掉率')
  }
  const { rolls, opened = 0 } = boss
  const small = rolls + opened < 15
  return en
    ? 'Estimates · ' + rolls + ' group rolls · ' + opened + ' loots' + (small ? ' · Small sample' : '')
    : '估算掉率 · 掷骰 ' + rolls + ' 场 · 拾取 ' + opened + ' 次' + (small ? ' · 样本较少' : '')
}
/** The chance that a kill gives any of the shared recipes. */
export function recipeRate(encounter: number) {
  const recipe = odds.bosses[key(encounter)]?.recipe
  return recipe ? percent(recipe) : undefined
}
export function lootTerms(encounter: number) {
  return (lootData.bosses[key(encounter)] ?? []).map((id) => search(lootRow(id)!)).join('|')
}
/** Stands for the loot that no boss of an instance drops. */
export const extraIcon = 'inv_box_01'
/** Without a verified name in this language, the kind of the creature has to do. */
export type LootGroup = { kind: ZoneKind; name?: string; items: LootItem[]; recipes: LootItem[] }
const zoneRows = (zone: string) => lootData.zones[zoneArtKey(zone) ?? ''] ?? []
export const zoneLootCount = (zone: string) =>
  new Set(zoneRows(zone).flatMap(({ items, recipes = [] }) => [...items, ...recipes])).size
/** What trash, rares and chests of an instance drop. The creature's name finds its loot as well. */
export function zoneLoot(zone: string, locale: Locale = currentLocale()): LootGroup[] {
  const lang = locale === 'en' ? 1 : locale === 'zh-TW' ? 2 : 0
  const groups = zoneRows(zone).map(({ kind, name: names = [], items, recipes = [] }): LootGroup => {
    const read = (ids: number[], source?: LootSource) => ids.map((id) => {
      const loot = displayLoot(lootRow(id)!, locale, source)
      return { ...loot, shared: false, terms: [loot.terms, ...names].join('|') }
    })
    return { kind, name: names[lang] ?? undefined, items: read(items), recipes: read(recipes, 'recipe') }
  })
  // Unnamed groups share one list above the names, or they would seem to belong to the last of them.
  return zoneKinds.flatMap((kind) => {
    const own = groups.filter((group) => group.kind === kind)
    const rest = own.filter((group) => !group.name)
    const items = rest.flatMap((group) => group.items)
    const recipes = [...new Map(rest.flatMap((group) => group.recipes).map((item) => [item.id, item])).values()]
    return [...(rest.length ? [{ kind, items, recipes }] : []), ...own.filter((group) => group.name)]
  })
}
export const groupItems = (groups: LootGroup[]) => groups.flatMap(({ items, recipes }) => [...items, ...recipes])
export function zoneLootTerms(zone: string) {
  return groupItems(zoneLoot(zone)).map((item) => item.terms).join('|')
}
