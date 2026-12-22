import type { Fight } from './model.ts'
import { language } from './locale.ts'

// All maps face north. World X grows north and Y grows west. The image origin
// is the north-west corner, never the bounding box of this particular pull.
declare const MAP_IMAGES: Record<string, string>
const images = typeof MAP_IMAGES === 'undefined' ? {} : MAP_IMAGES
export type WorldRect = readonly [minX: number, minY: number, maxX: number, maxY: number]
export type RaidMap = {
  id: number
  map: number
  name: string
  en: string
  src: string
  kind: 'minimap' | 'terrain' | 'atlas'
  world: WorldRect
}
const bosses = new Map<number, RaidMap>()
const floors = new Map<number, RaidMap[]>()
function floor(
  id: number,
  map: number,
  name: string,
  en: string,
  world: WorldRect,
  encounters: number[],
  kind: RaidMap['kind'] = 'minimap',
) {
  const entry: RaidMap = {
    id,
    map,
    name,
    en,
    world,
    kind,
    // The in-game Blackrock Spire charts have localized names in the artwork.
    get src() {
      if (kind === 'atlas' && language() && images[id + '-en']) return images[id + '-en']
      return images[id] || ''
    },
  }
  const list = floors.get(map) ?? []
  list.push(entry)
  floors.set(map, list)
  for (const encounter of encounters) bosses.set(encounter, entry)
}
// File IDs, source versions, projections and limitations are in docs/MAPS.md.
floor(
  1030521,
  3052,
  '深穴',
  'The Barrow Deeps',
  [40.12, -1036.2, 1607.41, 1313.58],
  [3483, 3484, 3485, 3486, 3487, 3488, 3489, 3490, 3491],
)
floor(
  1029811,
  2981,
  '海加尔峰',
  'Hyjal Summit',
  [-5931.37, 3263.93, -4139.81, 5949.96],
  [3337, 3338, 3339, 3340, 3341, 3342, 3343, 3344],
)
floor(1029812, 2981, '渊林', 'The Undergrove', [-5550, 3500, -4660, 4835], [3345, 3346], 'terrain')
floor(
  1029813,
  2981,
  '根源尖塔',
  'The Rootspire',
  [-5170, 4800, -4910, 5190],
  [3347, 3348],
  'terrain',
)
floor(
  1029814,
  2981,
  '缚梦者之巅',
  'Dreambound Pinnacle',
  [-4860, 14155, -4700, 14395],
  [3349],
  'terrain',
)
floor(248, 249, '奥妮克希亚的巢穴', "Onyxia's Lair", [-223.83, -371.73, 98.25, 111.38], [1084])
floor(
  317,
  329,
  '十字军广场',
  "Crusader's Square",
  [3338.97, -3617.68, 3809.45, -2911.96],
  [472, 473, 474, 475, 476, 477, 478, 2796, 3760],
)
floor(
  318,
  329,
  '街巷',
  'The Gauntlet',
  [3498.97, -3967.68, 4169.45, -2961.96],
  [479, 480, 481, 482, 483, 484, 2795],
)
const spire: WorldRect = [-286.83, -876.25, 304.4, 10.59]
floor(251, 229, '蛛网隧道', 'Skitterweb Tunnels', spire, [268, 269, 270, 3761], 'atlas')
floor(252, 229, '霍德玛尔城', 'Hordemar City', spire, [267], 'atlas')
floor(253, 229, '黑手大厅', 'Hall of Blackhand', spire, [271], 'atlas')
floor(254, 229, '哈雷肯之巢', "Halycon's Lair", spire, [272, 273, 274], 'atlas')
floor(255, 229, '战斗之厅', 'Chamber of Battle', spire, [275], 'atlas')
floor(1002296, 229, '禁锢之厅', 'Hall of Binding', spire, [3062])
floor(1002297, 229, '黑石竞技场', 'Blackrock Stadium', spire, [3063, 3068, 3069, 3070])
floor(
  242,
  230,
  '禁闭室',
  'Detention Block',
  [248.64, -884.72, 1186.68, 522.34],
  [227, 228, 229, 230, 232, 234, 235],
)
floor(
  243,
  230,
  '暗炉城',
  'Shadowforge City',
  [495.3, -934.72, 1500.01, 572.34],
  [231, 233, 236, 237, 238, 239, 240, 241, 242, 243, 244, 2789, 2790, 2791],
)
floor(280, 349, '玛拉顿的洞穴', 'Caverns of Maraudon', [550, -827.5, 1200, 147.5], [422, 423, 424])
floor(
  281,
  349,
  '扎尔塔之墓',
  "Zaetar's Grave",
  [-208.33, -1158.75, 883.33, 478.75],
  [425, 426, 427, 428, 429],
)
floor(
  219,
  209,
  '祖尔法拉克',
  "Zul'Farrak",
  [1129.17, 241.67, 2052.08, 1625],
  [593, 594, 595, 596, 597, 598, 599, 600],
)
floor(
  1030391,
  3039,
  '克罗多克要塞',
  "Krol'dok Stronghold",
  [-7850.41, -5174.26, -6613.28, -3318.55],
  [3449, 3450, 3451, 3452, 3453],
)
floor(
  1029941,
  2994,
  '奥卡兹监狱',
  'Alcaz Prison',
  [-8937.44, 2742.79, -8709.29, 3085.02],
  [3403, 3410, 3415],
)
floor(
  1029942,
  2994,
  '最高戒备区',
  'Maximum Security',
  [-8937.44, 2742.79, -8709.29, 3085.02],
  [3418, 3409],
)

export function mapForEncounter(encounter: number) {
  return bosses.get(encounter)
}

export function mapPosition(m: RaidMap, p: { x: number; y: number }) {
  const [x1, y1, x2, y2] = m.world
  return { u: (y2 - p.y) / (y2 - y1), v: (x2 - p.x) / (x2 - x1) }
}
export function floorFrame(m: RaidMap) {
  const [x1, y1, x2, y2] = m.world
  return { x: -(y2 + y1) / 2, y: -(x2 + x1) / 2, w: y2 - y1, h: x2 - x1 }
}
export function screenRect(
  m: RaidMap,
  position: (p: { x: number; y: number }) => { x: number; y: number },
) {
  const [x1, y1, x2, y2] = m.world
  const nw = position({ x: x2, y: y2 }),
    se = position({ x: x1, y: y1 })
  return { x: nw.x, y: nw.y, w: se.x - nw.x, h: se.y - nw.y }
}
// An encounter ID selects the floor even where two floors overlap in X/Y.
// For trash, prefer a known subzone or prompt for a manual floor selection.
// Demo positions were invented around a generic origin, never tied to art.
export function mapOptions(f: Fight) {
  const empty = { available: [] as RaidMap[], selected: undefined as RaidMap | undefined }
  if (f.file === '示例团本.txt' || f.actors.some((a) => a.id.startsWith('Player-9900-')))
    return empty
  const known = mapForEncounter(f.encounter)
  const map = f.mapId || known?.map
  if (!map || (known && known.map !== map) || !floors.has(map)) return empty
  const points = f.actors
    .filter((a) => a.kind === 'player' || a.kind === 'boss')
    .map((a) => a.samples[Math.floor(a.samples.length / 2)])
    .filter(Boolean)
  if (!points.length) return empty
  const available = floors.get(map)!.filter((m) => {
    // Source builds have measurements but no game art. Keep playback on
    // the actual sampled coordinates, with a distance grid and no empty tile.
    if (typeof MAP_IMAGES !== 'undefined' && !m.src) return false
    const [x1, y1, x2, y2] = m.world
    return (
      points.filter((p) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2).length >=
      points.length * 0.5
    )
  })
  if (!available.length) return empty
  if (known) return available.includes(known) ? { available, selected: known } : empty
  const sub = (f.subzone || '').toLowerCase()
  const named = available.find((m) => m.name === sub || m.en.toLowerCase() === sub)
  const selected = named ?? (available.length === 1 ? available[0] : undefined)
  return { available, selected }
}
