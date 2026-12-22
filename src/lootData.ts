// One snapshot feeds the desktop journal, worn gear and the Lua generator.
// Keys are DungeonEncounter.ID and Item.ID. Neither is an NPC ID or a spell ID.
import snapshot from './gear/loot.json' with { type: 'json' }
export type LootSource = 'chest' | 'token' | 'tribute' | 'event'
  | 'quest' | 'alliance' | 'horde' | 'hunter' | 'hordeOnly'
  | 'hunterBook' | 'shard' | 'mount' | 'blueprint' | 'recipe' | 'book' | 'key' | 'other'
export type LootRow = [
  id: number, zhCN: string | null, enUS: string, zhTW: string | null, quality: number,
  level: number, inventory: number, file: number, icon: string, kind: number, sub: number,
]
export const lootData = snapshot as unknown as {
  build: string
  date: string
  items: LootRow[]
  bosses: Record<number, number[]>
  sources: Record<number, Record<number, LootSource>>
}
let lookup: Map<number, LootRow> | undefined
export function lootRow(id: number): LootRow | undefined {
  lookup ??= new Map(lootData.items.map((row) => [row[0], row]))
  return lookup.get(id)
}
