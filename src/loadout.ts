// Offline lookups for the opening COMBATANT_INFO snapshot: worn items, enchants and talents.
// The tables come from scripts/gamedata.mjs. Nothing here reaches the network.
import type { Actor } from './model.ts'
import { currentLocale } from './locale.ts'
import { lootRow } from './lootData.ts'
import { localizedLootName, provisionalLootName } from './lootCache.ts'
import { traditional } from './traditional.ts'
import itemData from './gear/items.json' with { type: 'json' }
import enchantData from './gear/enchants.json' with { type: 'json' }
import talentData from './gear/talents.json' with { type: 'json' }

export type Pair = [zh: string, en: string]
export type Item = {
  id: number
  zh: string
  en: string
  /** 0 poor, 1 common, 2 uncommon, 3 rare, 4 epic, 5 legendary, 6 artifact. */
  quality: number
  /** Client InventoryType. */
  type: number
  icon: string
  /** Item class times 100 plus subclass, e.g. 202 bow, 219 wand, 406 shield. */
  kind: number
  set: number
}
type Row = (string | number)[]
const tables = itemData as unknown as { build: string; icons: string[]; items: Row[]; sets: Row[] }
let itemIndex: Map<number, Row> | undefined
let setIndex: Map<number, Row> | undefined
let enchantIndex: Map<number, Row> | undefined
export const dataBuild = tables.build
export function item(id: number): Item | undefined {
  itemIndex ??= new Map(tables.items.map((row) => [row[0] as number, row]))
  const row = itemIndex.get(id)
  const drop = lootRow(id)
  if (drop && drop[6] && (drop[9] === 2 || drop[9] === 4)) {
    return {
      id,
      zh: localizedLootName(drop, 'zh-CN') || '',
      en: drop[2],
      quality: drop[4],
      type: drop[6],
      icon: drop[8],
      kind: drop[9] * 100 + drop[10],
      set: (row?.[7] as number) || 0,
    }
  }
  if (!row) return
  return {
    id,
    zh: row[1] as string,
    en: row[2] as string,
    quality: row[3] as number,
    type: row[4] as number,
    icon: tables.icons[row[5] as number] || '',
    kind: row[6] as number,
    set: (row[7] as number) || 0,
  }
}
export function itemName(id: number, english: boolean) {
  const locale = english ? 'en' : currentLocale() === 'zh-TW' ? 'zh-TW' : 'zh-CN'
  const local = lootRow(id)
  if (local) return localizedLootName(local, locale) ?? provisionalLootName(id, locale) ?? local[2]
  const it = item(id)
  // Here 里 spells a foreign name, except in a lining (衬里) and in 表里.
  if (it?.zh && locale === 'zh-TW') return traditional(it.zh).replace(/(?<![襯表])裡/g, '里')
  return it ? (english ? it.en : it.zh || it.en) : '#' + id
}
/** Display text of a permanent or temporary enchant, e.g. 敏捷 +9. */
export function enchant(id: number): { zh: string; en: string; source: string } | undefined {
  enchantIndex ??= new Map((enchantData as Row[]).map((row) => [row[0] as number, row]))
  const row = enchantIndex.get(id)
  return row && { zh: row[1] as string, en: row[2] as string, source: row[3] as string }
}
export function enchantName(id: number, english: boolean, locale = currentLocale()) {
  const e = enchant(id)
  if (!e) return '#' + id
  const text = english ? e.en : e.zh || e.en
  // Item suffixes have no numeric value in COMBATANT_INFO.
  const label = text.replace(/\+\$i /g, '') + (text.includes('$i') ? (english ? ' (variable)' : '（数值浮动）') : '')
  return !english && locale === 'zh-TW' ? traditional(label) : label
}

export const slots: { zh: string; en: string }[] = [
  { zh: '头部', en: 'Head' },
  { zh: '颈部', en: 'Neck' },
  { zh: '肩部', en: 'Shoulders' },
  { zh: '衬衫', en: 'Shirt' },
  { zh: '胸部', en: 'Chest' },
  { zh: '腰部', en: 'Waist' },
  { zh: '腿部', en: 'Legs' },
  { zh: '脚部', en: 'Feet' },
  { zh: '手腕', en: 'Wrists' },
  { zh: '手部', en: 'Hands' },
  { zh: '戒指一', en: 'Ring 1' },
  { zh: '戒指二', en: 'Ring 2' },
  { zh: '饰品一', en: 'Trinket 1' },
  { zh: '饰品二', en: 'Trinket 2' },
  { zh: '背部', en: 'Back' },
  { zh: '主手', en: 'Main hand' },
  { zh: '副手', en: 'Off hand' },
  { zh: '远程', en: 'Ranged' },
  { zh: '战袍', en: 'Tabard' },
]
/** Character-pane order: left column, right column, then the weapon row. */
export const paperDoll = {
  left: [0, 1, 2, 14, 4, 3, 18, 8],
  right: [9, 5, 6, 7, 10, 11, 12, 13],
  weapons: [15, 16, 17],
}
const SHIRT = 3,
  TABARD = 18,
  MAIN = 15,
  OFF = 16
// Slots nearly every raider enchants. Head, neck, cloak and ranged enchants exist but
// are situational, so their absence is not reported as a gap.
const core = new Set([4, 6, 7, 8, 9, MAIN])
const isWeapon = (kind: number) => kind >= 200 && kind < 300
const isShield = (kind: number) => kind === 406
/** True when a missing permanent enchant in this slot is worth pointing out. */
export function expectsEnchant(slot: number, id: number) {
  if (!id) return false
  if (core.has(slot)) return slot !== MAIN || item(id)?.kind !== 220 // fishing pole
  if (slot !== OFF) return false
  const kind = item(id)?.kind
  return kind !== undefined && (isWeapon(kind) || isShield(kind))
}

export type GearReport = {
  /** Worn pieces, shirt and tabard included. */
  count: number
  /** Mean item level over the sixteen or seventeen slots that carry stats. */
  level: number
  enchanted: number
  expected: number
  /** Slot indexes that should carry a permanent enchant and do not. */
  missing: number[]
  /** Temporary enchants on main hand and off hand, when present. */
  temp: number[]
  sets: { id: number; zh: string; en: string; count: number; size: number }[]
}
export function gearReport(actor: Actor): GearReport | undefined {
  const gear = actor.gear
  if (!gear?.some((g) => g.id)) return
  let sum = 0,
    slotsCounted = 0,
    count = 0,
    enchanted = 0,
    expected = 0
  const missing: number[] = [],
    temp: number[] = [],
    worn = new Map<number, number>()
  const mainHand = gear[MAIN]?.id ? item(gear[MAIN].id) : undefined
  // A two-hander fills both hands, so the empty off hand is not averaged in.
  const twoHanded = mainHand?.type === 17 && !gear[OFF]?.id
  gear.forEach((g, slot) => {
    if (g.id) count++
    if (slot === SHIRT || slot === TABARD) return
    if (slot === OFF && twoHanded) return
    slotsCounted++
    if (!g.id) return
    sum += g.ilvl
    if (g.temp) temp.push(g.temp)
    if (expectsEnchant(slot, g.id)) {
      expected++
      if (g.enchant) enchanted++
      else missing.push(slot)
    }
    const set = item(g.id)?.set
    if (set) worn.set(set, (worn.get(set) || 0) + 1)
  })
  setIndex ??= new Map(tables.sets.map((row) => [row[0] as number, row]))
  const sets = [...worn]
    .filter(([, n]) => n >= 2)
    .map(([id, n]) => {
      const row = setIndex!.get(id)
      return {
        id,
        zh: (row?.[1] as string) || '',
        en: (row?.[2] as string) || 'Set ' + id,
        count: n,
        size: (row?.[3] as number) || 0,
      }
    })
    .sort((a, b) => b.count - a.count)
  return {
    count,
    level: slotsCounted ? sum / slotsCounted : 0,
    enchanted,
    expected,
    missing,
    temp,
    sets,
  }
}

export type TalentNode = {
  node: number
  row: number
  col: number
  max: number
  rank: number
  spell: number
  zh: string
  en: string
  icon: string
}
export type TalentBuild = {
  tabs: { zh: string; en: string; points: number; rows: number; nodes: TalentNode[] }[]
  /** Parent then child node. The child needs the parent at full rank. */
  arrows: [number, number][]
  /** Points per tab, e.g. 31/20/0. */
  split: string
  /** Index of the tab with the most points. */
  main: number
  total: number
  /** Points in nodes this table does not know, after a game patch for example. */
  unknown: number
}
type Tree = { tabs: Pair[]; nodes: Row[]; arrows: [number, number][] }
const trees = talentData as unknown as Record<string, Tree>
export const hasTalentTree = (spec?: number) => !!spec && Object.hasOwn(trees, spec)
/** Lays the logged talent ranks onto the three classic tabs of the class. */
export function talentBuild(actor: Actor): TalentBuild | undefined {
  if (actor.spec && actor.talents) return talentLayout(actor.spec, actor.talents)
}

export function talentLayout(spec: number, talents: { node: number; rank: number }[]): TalentBuild | undefined {
  const tree = trees[spec]
  if (!tree) return
  const ranks = new Map(talents.map((t) => [t.node, t.rank]))
  const tabs = tree.tabs.map(([zh, en]) => ({
    zh,
    en,
    points: 0,
    rows: 7,
    nodes: [] as TalentNode[],
  }))
  let known = 0
  for (const n of tree.nodes) {
    const tab = tabs[n[1] as number]
    const max = n[4] as number
    const rank = Math.min(ranks.get(n[0] as number) || 0, max)
    tab.points += rank
    known += ranks.has(n[0] as number) ? (ranks.get(n[0] as number) as number) : 0
    tab.rows = Math.max(tab.rows, (n[2] as number) + 1)
    tab.nodes.push({
      node: n[0] as number,
      row: n[2] as number,
      col: n[3] as number,
      max,
      rank,
      spell: n[5] as number,
      zh: n[6] as string,
      en: n[7] as string,
      icon: n[8] as string,
    })
  }
  const total = talents.reduce((sum, t) => sum + t.rank, 0)
  const points = tabs.map((t) => t.points)
  return {
    tabs,
    arrows: tree.arrows,
    split: points.join('/'),
    main: points.indexOf(Math.max(...points)),
    total,
    unknown: Math.max(0, total - known),
  }
}
/** Short build label such as 奥术 31/20/0. Empty when nothing was logged. */
export function buildLabel(actor: Actor, english: boolean) {
  const build = talentBuild(actor)
  if (!build || !build.total) return ''
  const tab = build.tabs[build.main]
  return (english ? tab.en : tab.zh) + ' ' + build.split
}

export type MemberLoadout = {
  actor: Actor
  gear?: GearReport
  build?: TalentBuild
  /** Item level the client wrote into the advanced log, when present. */
  logged?: number
}
export function memberLoadout(actor: Actor): MemberLoadout {
  return {
    actor,
    gear: gearReport(actor),
    build: talentBuild(actor),
    logged: actor.samples.find((s) => s.level)?.level,
  }
}
/** The client's own figure when the log has one, else the average of the listed pieces. */
export const loadoutLevel = (m: MemberLoadout) => m.logged || m.gear?.level || 0
export const hasLoadout = (actor: Actor) =>
  !!actor.gear?.some((g) => g.id) || !!actor.talents?.length

/** Plain text for a chat window. One member per line. */
export function teamText(
  rows: MemberLoadout[],
  name: (id: string) => string,
  klass: (spec?: number) => string,
  english: boolean,
) {
  return rows
    .map((m) => {
      const parts = [name(m.actor.id), klass(m.actor.spec)]
      const label = buildLabel(m.actor, english)
      if (label) parts.push(label)
      const level = loadoutLevel(m)
      if (level) parts.push((english ? 'ilvl ' : '装等 ') + level.toFixed(1))
      if (m.gear) {
        parts.push(
          m.gear.missing.length
            ? (english ? 'No enchant: ' : '未附魔：') +
                m.gear.missing
                  .map((i) => (english ? slots[i].en : slots[i].zh))
                  .join(english ? ', ' : '、')
            : m.gear.expected
              ? english
                ? 'Enchants complete'
                : '附魔齐全'
              : '',
        )
      }
      return parts.filter(Boolean).join(english ? ' · ' : ' · ')
    })
    .join('\n')
}
