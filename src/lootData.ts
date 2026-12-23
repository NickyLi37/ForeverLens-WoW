// One snapshot feeds the desktop journal, worn gear and the Lua generator.
// Keys are DungeonEncounter.ID and Item.ID. Neither is an NPC ID or a spell ID.
import snapshot from './gear/loot.json' with { type: 'json' }
export type LootSource = 'chest' | 'token' | 'tribute' | 'event' | 'companion'
  | 'quest' | 'alliance' | 'horde' | 'hunter' | 'hordeOnly'
  | 'hunterBook' | 'shard' | 'mount' | 'blueprint' | 'recipe' | 'book' | 'key' | 'other'
export type LootRow = [
  id: number, zhCN: string | null, enUS: string, zhTW: string | null, quality: number,
  level: number, inventory: number, file: number, icon: string, kind: number, sub: number,
]
// In the order a page shows them.
export const zoneKinds = ['rare', 'elite', 'chest', 'trash', 'unconfirmed'] as const
export type ZoneKind = (typeof zoneKinds)[number]
export type ZoneLoot = {
  kind: ZoneKind
  /** Unconfirmed drops and most trash belong to nobody in particular. */
  npc?: number
  object?: number
  name?: [zhCN: string | null, enUS: string, zhTW: string | null]
  items: number[]
  /** Recipes this creature shares with bosses and with others here. `items` may be empty then. */
  recipes?: number[]
}
export const lootData = snapshot as unknown as {
  build: string
  date: string
  items: LootRow[]
  bosses: Record<number, number[]>
  sources: Record<number, Record<number, LootSource>>
  /** What no encounter of an instance drops, by the key of its artwork. */
  zones: Record<string, ZoneLoot[]>
}
let lookup: Map<number, LootRow> | undefined
export function lootRow(id: number): LootRow | undefined {
  lookup ??= new Map(lootData.items.map((row) => [row[0], row]))
  return lookup.get(id)
}
