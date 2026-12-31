import { raidName } from './art.ts'
import { hiddenFromJournal, identifyBoss, type CatalogEntry } from './catalog.ts'
import { allAbilities, type AbilityUse } from './keyAbilities.ts'
import type { Fight, LogEvent } from './model.ts'
import { pullData } from './reviewMetrics.ts'

/** A boss that the catalogue does not know. A new raid opens without a test server, so for some
 * days the player's own log is all there is. */
export const isStranger = (f: Fight) =>
  f.result !== 'pack' && f.encounter > 0 && !identifyBoss(f) && !hiddenFromJournal(f.encounter)

/** These bosses as entries of the journal, under the names that the log gives them. */
export function strangers(all: Fight[]): CatalogEntry[] {
  const found = new Map<number, CatalogEntry>()
  // In the order in which they were met.
  for (const f of all.filter(isStranger).sort((a, b) => a.started.localeCompare(b.started))) {
    if (found.has(f.encounter)) continue
    const zone = raidName(f)
    found.set(f.encounter, {
      mapId: f.mapId ?? 0,
      zone,
      zoneEn: zone,
      raid: f.size > 5,
      encounter: f.encounter,
      name: f.name,
      nameEn: f.name,
      iconKind: 'model',
    })
  }
  return [...found.values()]
}

/** What one ability did in all pulls together. */
export type BookRow = {
  spell: string
  spellId?: number
  ids: number[]
  /** Who used it, the busiest one first. Empty where the log names no source. */
  by: string[]
  /** How often it came, with the casts that were interrupted. Missing for what shows only by its
   * hits or its aura. */
  casts?: number
  /** Usual seconds from one use to the next, from and to. Twice the same if they are steady. */
  gap?: [number, number]
  /** The shortest and the longest time there was. */
  reach?: [number, number]
  /** The most members it hit or lay on in one pull. */
  people: number
  damage: number
  deaths: number
  kicked: number
  dispelled: number
  /** Its first use in every pull that has it, the latest pull first. */
  seen: { fight: Fight; t: number }[]
}

type Use = AbilityUse & { by: Map<string, number>; gaps: number[]; dispelled: number }

/** Several lines for the targets of one cast lie closer together than this. */
const oneCast = 1
/** Without a cast in the log, hits and auras this close together come from one use. */
const oneWave = 2.5
/** What comes more often without a cast is a steady effect and has no interval. */
const steadily = 5
/** Markers of the developers and the look of a creature that appears. Not shown in the game. */
const internal = ({ spell, spellId }: Pick<LogEvent, 'spell' | 'spellId'>) =>
  /\bDNT\b/.test(spell) || spellId === 26586

/** By pull. A pull does not change once it was read. */
const read = new WeakMap<Fight, Use[]>()
function usesOf(f: Fight): Use[] {
  const known = read.get(f)
  if (known) return known
  const { r, data } = pullData(f)
  const kind = (id: string) => r.actors.get(id)?.kind
  // Creatures near the room are in the log too. Those in the fight hit a member or are hit by one.
  const foes = new Set<string>()
  const harm = ['damage', 'miss', 'debuff']
  for (const e of f.events) {
    if (kind(e.src) === 'boss') foes.add(e.src)
    if (!harm.includes(e.kind)) continue
    if (kind(e.src) === 'enemy' && kind(e.dst) === 'player') foes.add(e.src)
    if (kind(e.dst) === 'enemy' && ['player', 'pet'].includes(kind(e.src) ?? '')) foes.add(e.dst)
  }
  const rows = new Map<string, Use>()
  const add = (use: AbilityUse) =>
    rows.set(use.spell, { ...use, by: new Map(), gaps: [], dispelled: 0 })
  for (const use of allAbilities(f, r, data)) if (!internal(use)) add(use)
  const fresh = (e: LogEvent) => !e.extra && !e.stackDown
  // An enrage may have no cast either.
  for (const e of f.events)
    if (e.kind === 'buff' && fresh(e) && foes.has(e.src) && foes.has(e.dst) && !rows.has(e.spell))
      if (e.spell && !internal(e))
        add({
          ...{ spell: e.spell, spellId: e.spellId, ids: e.spellId ? [e.spellId] : [] },
          ...{ people: 0, damage: 0, deaths: 0, first: e.t },
        })
  // An interrupted cast has a start alone, an instant one no start.
  const slow = new Set(f.events.flatMap((e) => (e.kind === 'start' && foes.has(e.src) ? e.spell : [])))
  const uses = new Set<Use>()
  const begun = new Map<string, number>()
  const waves = new Map<Use, number>()
  for (const e of f.events) {
    if (e.kind === 'dispel') {
      const row = rows.get(e.extra ?? '')
      if (row) row.dispelled++
      continue
    }
    const row = rows.get(e.spell)
    const lies = !r.actors.has(e.src) && kind(e.dst) === 'player'
    if (!row || !(foes.has(e.src) || lies)) continue
    const cast = e.kind === 'cast' || e.kind === 'start'
    if (!cast && !['damage', 'debuff', 'buff'].includes(e.kind)) continue
    uses.add(row)
    const who = r.actors.get(e.src)?.name
    if (who) row.by.set(who, (row.by.get(who) ?? 0) + 1)
    let key = e.spell
    if (row.casts !== undefined) {
      if (e.kind !== (slow.has(e.spell) ? 'start' : 'cast')) continue
      key = e.src + '|' + e.spell
      if (e.t - (begun.get(key) ?? -Infinity) < oneCast) continue
    } else {
      if (cast || e.stackDown) continue
      // The last event ends a wave, the time between two goes from start to start.
      const last = waves.get(row) ?? -Infinity
      waves.set(row, e.t)
      if (e.t - last <= oneWave) continue
    }
    const before = begun.get(key)
    if (before !== undefined) row.gaps.push(e.t - before)
    begun.set(key, e.t)
  }
  const list = [...uses]
  read.set(f, list)
  return list
}

/** The usual time between two uses. Three in four close to the middle one make it steady. Of many,
 * the shortest and the longest tenth are left out. */
export function interval(gaps: number[]): [number, number] | undefined {
  if (!gaps.length) return
  const cut = Math.floor(gaps.length / 10)
  const sorted = [...gaps].sort((a, b) => a - b).slice(cut, gaps.length - cut)
  const middle = sorted[(sorted.length - 1) >> 1]
  const near = sorted.filter((g) => Math.abs(g - middle) <= Math.max(1, middle / 10))
  return near.length * 4 >= sorted.length * 3 ? [middle, middle] : [sorted[0], sorted.at(-1)!]
}

/** Whether all of it is known already, so that it can be shown at once. */
export const wasRead = (pulls: Fight[]) => pulls.every((f) => read.has(f))

/** Every ability that these pulls of one boss show. */
export function bossBook(pulls: Fight[]): BookRow[] {
  const rows: (Omit<BookRow, 'by' | 'gap'> & { by: Map<string, number>; gaps: number[] })[] = []
  for (const fight of [...pulls].sort((a, b) => b.started.localeCompare(a.started)))
    for (const use of usesOf(fight)) {
      // One ability can have several numbers, and one number two names in two languages.
      let row = rows.find(
        (x) => x.spell === use.spell || use.ids.some((id) => x.ids.includes(id)),
      )
      if (!row) {
        const { spell, spellId } = use
        row = {
          ...{ spell, spellId, ids: [], by: new Map(), gaps: [], seen: [] },
          ...{ people: 0, damage: 0, deaths: 0, kicked: 0, dispelled: 0 },
        }
        rows.push(row)
      }
      row.ids = [...new Set([...row.ids, ...use.ids])]
      for (const [name, n] of use.by) row.by.set(name, (row.by.get(name) ?? 0) + n)
      if (use.casts !== undefined) row.casts = (row.casts ?? 0) + use.casts + (use.halted ?? 0)
      row.gaps.push(...use.gaps)
      row.people = Math.max(row.people, use.people)
      row.damage += use.damage
      row.deaths += use.deaths
      row.kicked += use.kicked ?? 0
      row.dispelled += use.dispelled
      row.seen.push({ fight, t: use.first })
    }
  return rows.map(({ by, gaps, ...row }): BookRow => {
    const gap = interval(gaps)
    return {
      ...row,
      by: [...by].sort((a, b) => b[1] - a[1]).map(([name]) => name),
      ...(gap &&
        (row.casts || gap[0] >= steadily) && { gap, reach: [Math.min(...gaps), Math.max(...gaps)] }),
    }
  })
}
