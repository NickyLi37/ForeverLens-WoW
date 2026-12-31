import { raidName } from './art.ts'
import { bossNames, zoneNames } from './clientNames.ts'
import { catalog, zoneArtKey, encounterEntry, identifyBoss, type CatalogEntry } from './catalog.ts'
import { isReset, type Choices } from './counted.ts'
import type { Fight } from './model.ts'

export type HomeSlot = { boss: CatalogEntry; pulls: number; chosen?: Fight }
export type HomeZone = {
  zone: string
  zoneEn: string
  map: number
  raid: boolean
  level?: string
  size?: number
  // Progress counts distinct catalog entries. Pulls include repeat and unlisted encounters.
  total: number
  tried: number
  wins: number
  pulls: number
  kills: number
  packs: number
  chosen?: Fight
  latest?: Fight
  slots?: HomeSlot[]
}

export type HomeHit = { zone: HomeZone; boss?: CatalogEntry; chosen?: Fight }

const raidSize: Record<number, number> = { 3052: 10, 2981: 20, 249: 40 }
const aliases: Record<string, string> = {
  深穴: 'BD',
  海加尔峰: '海山 海加尔山 海加爾峰 海加爾山',
  奥妮克希亚的巢穴: '黑龙 黑龙公主 奧妮克希亞的巢穴 Ony',
  黑石塔上层: '黑上 UBRS',
  黑石塔下层: '黑下 LBRS',
  黑石深渊: '黑深 BRD',
  斯坦索姆: 'STSM Strat',
  通灵学院: 'Scholo',
  暴风城监狱: '暴风监狱 Stockades',
  祖尔法拉克: '祖法 ZF',
  血色修道院: '血色 SM',
}
const clean = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s’'‧·,:.#-]/g, '')

// Pre-index only static data. Search never reads log events or player identities.
type ZoneIndex = {
  card: HomeZone
  names: string[]
  bosses: { boss: CatalogEntry; names: string[] }[]
}
const zones = new Map<string, ZoneIndex>()
const english = new Map<string, string>()
const shortNames = new Map<string, string>()
const mapIds = new Set(catalog.map((b) => b.mapId))
for (const b of catalog) {
  if (!zones.has(b.zone)) {
    const card: HomeZone = {
      zone: b.zone,
      zoneEn: b.zoneEn,
      map: b.mapId,
      raid: b.raid,
      size: b.raid ? raidSize[b.mapId] : undefined,
      level: b.level,
      total: 0,
      tried: 0,
      wins: 0,
      pulls: 0,
      kills: 0,
      packs: 0,
    }
    english.set(clean(b.zoneEn), b.zone)
    const extra = [...(aliases[b.zone]?.split(' ') || []), ...zoneNames(zoneArtKey(b.zone)!)]
    for (const alias of extra) shortNames.set(clean(alias), b.zone)
    zones.set(b.zone, { card, names: [b.zone, b.zoneEn, ...extra].map(clean), bosses: [] })
  }
  const index = zones.get(b.zone)!
  index.card.total++
  index.bosses.push({ boss: b, names: [b.name, b.nameEn, ...(b.aliases || []), ...bossNames(b.encounter)].map(clean) })
}

type Term = { key: string; zone?: string; map?: number; encounter?: number }

function searchTerms(query: string): Term[] {
  return query
    .normalize('NFKC')
    .replace(/#\s+(?=\d)/g, '#')
    .trim()
    .split(/\s+/)
    .map((part) => {
      const key = clean(part)
      // Map 229 and encounter 229 refer to different instances. A # always means a boss.
      const map = part.match(/^(?:map|地图):?(\d+)$/i)
      if (map) return { key, map: Number(map[1]) }
      if (/^#?\d+$/.test(part)) {
        const id = Number(key)
        if (!part.startsWith('#') && mapIds.has(id)) return { key, map: id }
        const boss = encounterEntry(id)
        if (boss || part.startsWith('#')) return { key, encounter: boss?.encounter ?? -1 }
      }
      // Keep number components of names like "Electrocutioner 6000" searchable.
      return { key, zone: shortNames.get(key) }
    })
    .filter((term) => term.key)
}

function rank(names: string[], phrase: string) {
  if (names.includes(phrase)) return 0
  return names.some((name) => name.startsWith(phrase)) ? 1 : 2
}

function searchZone(zone: HomeZone, terms: Term[]) {
  const results: { score: number; boss?: CatalogEntry }[] = []
  const index = zones.get(zone.zone)
  if (!index) return results
  const remaining = terms.filter((term) => {
    if (term.map !== undefined) return zone.map !== term.map
    if (term.zone) return zone.zone !== term.zone
    return term.encounter !== undefined || !index.names.some((s) => s.includes(term.key))
  })
  if (remaining.some((term) => term.map !== undefined || term.zone)) return results
  if (!remaining.length) {
    const phrase = terms.map((term) => term.key).join('')
    const direct = terms.every((term) => term.zone || term.map !== undefined)
    const score = direct ? 0 : rank(index.names, phrase)
    results.push({ score })
    // A zone filter alone must not expand into its entire roster. A partial zone
    // match can still include a full boss name, e.g. "Onyxia's Lair Onyxia".
    if (score > 0) {
      for (const { boss, names } of index.bosses) {
        if (names.includes(phrase) || terms.some((t) => names.includes(t.key)))
          results.push({ boss, score: 0 })
      }
    }
    return results
  }
  const phrase = remaining.map((term) => term.key).join('')
  const direct = remaining.some((term) => term.encounter !== undefined)
  for (const { boss, names } of index.bosses) {
    const match = remaining.every((term) =>
      term.encounter !== undefined
        ? term.encounter === boss.encounter
        : names.some((s) => s.includes(term.key)),
    )
    if (match) results.push({ boss, score: direct ? 0 : rank(names, phrase) })
  }
  return results
}

export function matchesHome(zone: HomeZone, query: string) {
  const terms = searchTerms(query)
  return !terms.length || searchZone(zone, terms).length > 0
}

export function homeSearch(data: ReturnType<typeof homeData>, query: string): HomeHit[] {
  const terms = searchTerms(query)
  if (!terms.length) return []
  // The list is newest first. Keep the first kill for each canonical
  // encounter, otherwise its most recent attempt. Never fall back to a zone kill.
  const chosen = new Map<number, Fight>()
  for (const f of data.counted) {
    const b = identifyBoss(f)
    if (!b) continue
    const old = chosen.get(b.encounter)
    if (!old || (old.result !== 'kill' && f.result === 'kill')) chosen.set(b.encounter, f)
  }
  const results: { score: number; hit: HomeHit }[] = []
  for (const zone of [...data.raids, ...data.dungeons]) {
    for (const { score, boss } of searchZone(zone, terms)) {
      const hit = boss
        ? { zone, boss, chosen: chosen.get(boss.encounter) }
        : { zone, chosen: zone.chosen }
      results.push({ score, hit })
    }
  }
  return results
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(!!b.hit.chosen) - Number(!!a.hit.chosen) ||
        Number(!!a.hit.boss) - Number(!!b.hit.boss),
    )
    .map((result) => result.hit)
}

function describe(zone: HomeZone, list: Fight[]): HomeZone {
  const tried = new Set<number>()
  const wins = new Set<number>()
  const pulls = list.filter((f) => f.result !== 'pack')
  const kills = pulls.filter((f) => f.result === 'kill')
  const slots: HomeSlot[] | undefined = zone.raid
    ? zones.get(zone.zone)?.bosses.map(({ boss }) => ({ boss, pulls: 0 }))
    : undefined
  for (const f of pulls) {
    const boss = identifyBoss(f)
    if (boss?.zone !== zone.zone) continue
    tried.add(boss.encounter)
    if (f.result === 'kill') wins.add(boss.encounter)
    const slot = slots?.find((s) => s.boss.encounter === boss.encounter)
    if (slot) {
      slot.pulls++
      if (!slot.chosen || (slot.chosen.result !== 'kill' && f.result === 'kill')) slot.chosen = f
    }
  }
  const latest = pulls[0] || list[0]
  return {
    ...zone,
    slots,
    tried: tried.size,
    wins: wins.size,
    pulls: pulls.length,
    kills: kills.length,
    packs: list.length - pulls.length,
    latest,
    chosen: kills[0] || latest,
  }
}

const activity = (z: HomeZone) => (z.pulls ? 2 : z.packs ? 1 : 0)

/** A pull that was reset at once stays in the list of recent fights and out of every count. */
export function homeData(all: readonly Fight[], choices: Choices = new Map()) {
  // The parser id includes the source file and line. Keep separate attempts at the
  // same time and prefer the settled result when a live segment gets an update.
  const byId = new Map<string, Fight>()
  for (const f of all) {
    const old = byId.get(f.id)
    if (!old || old.result === 'partial' || f.result !== 'partial') byId.set(f.id, f)
  }
  const ordered = [...byId.values()].sort((a, b) => b.started.localeCompare(a.started))
  const grouped = new Map<string, Fight[]>()
  const counted = ordered.filter((f) => f.result === 'pack' || !isReset(f, choices))
  for (const f of counted) {
    // An ambiguous Blackrock Spire pull must not be assigned to either wing by artwork.
    const label = identifyBoss(f)?.zone || raidName(f)
    const name = zones.has(label) ? label : english.get(clean(label))
    if (!name) continue
    if (!grouped.has(name)) grouped.set(name, [])
    grouped.get(name)!.push(f)
  }
  const cards = Array.from(zones.values(), ({ card }) =>
    describe(card, grouped.get(card.zone) || []),
  )
  const dungeons = cards.filter((z) => !z.raid)
  dungeons.sort(
    (a, b) =>
      activity(b) - activity(a) || (b.latest?.started || '').localeCompare(a.latest?.started || ''),
  )
  const recent = ordered.filter((f) => f.result !== 'pack')
  const pulls = counted.filter((f) => f.result !== 'pack')
  return {
    raids: cards.filter((z) => z.raid),
    dungeons,
    recent: recent.length ? recent : ordered,
    counted: pulls,
    pulls: pulls.length,
    kills: pulls.filter((f) => f.result === 'kill').length,
    packs: ordered.length - recent.length,
  }
}
