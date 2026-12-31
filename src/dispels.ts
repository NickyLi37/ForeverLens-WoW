import table from './dispellable.json' with { type: 'json' }
import type { Roster } from './analysis.ts'
import { spansFor } from './auras.ts'
import { guideFor } from './guidebook.ts'
import { identifyBoss } from './catalog.ts'
import type { Fight, LogEvent } from './model.ts'
import { contributor, supportEvents } from './playerStats.ts'

export type DispelKind = keyof typeof table
export const dispelKinds: Record<DispelKind, [string, string]> = {
  magic: ['魔法', 'Magic'],
  curse: ['诅咒', 'Curse'],
  disease: ['疾病', 'Disease'],
  poison: ['中毒', 'Poison'],
}
/** Type and full length of an effect. Nothing for one that no member can take off. */
const effects = new Map(
  (Object.entries(table) as [DispelKind, Record<string, number>][]).flatMap(([kind, list]) =>
    Object.entries(list).map(([id, seconds]) => [Number(id), { kind, seconds }] as const),
  ),
)
/**
 * The guide has these carried away before anybody takes them off, because something stays behind
 * or bursts where that happens. How long they lasted says nothing about whoever dispels.
 * Arcane Bloom, Lunar Mark and Fire, Umbral Mark and Fire, Mycosis, Mark of Doom.
 */
const carried = new Set([
  1291143, 1291144, 1313321, 1313330, 1271351, 1270650, 1271352, 1270651, 1258971, 1295704,
  1295713, 1296016,
])
export const carriedFirst = (id: number) => carried.has(id)
/** These clear one more effect every few seconds and leave no line of a dispel in the log. */
const steady: Partial<Record<DispelKind, number>> = { disease: 552, poison: 2893 }

/** dispelled: with a line in the log, or while such an effect was on the member. gone: removed
 * early without a line, as a totem, an immunity or Blessing of Freedom do it. */
export type DispelEnd = 'dispelled' | 'dead' | 'expired' | 'gone' | 'open'
export type DispelEntry = {
  who: string
  t: number
  /** Seconds on the member. Unknown when the log does not have the start. */
  wait?: number
  end: DispelEnd
}
export type DispelRow = {
  id: number
  spell: string
  kind?: DispelKind
  carried: boolean
  entries: DispelEntry[]
  /** Dispelled, and how long that took. */
  done: number
  median?: number
  slowest?: number
  /** Not dispelled, by what ended them. */
  left: Partial<Record<DispelEnd, number>>
  missed: number
}

const near = 0.15
/**
 * One row for each debuff that members took off each other in this fight, and for those that the
 * guide wants to be taken off. The clock runs from the moment it landed. It has no names and no
 * judgement in it: who was free to act, or out of reach, is not in the log.
 */
export function dispelSummary(f: Fight, r: Roster): DispelRow[] {
  const dispels = supportEvents(r, 'dispel').filter(
    (e) => e.extraId && e.aura !== 'buff' && contributor(r, e.dst),
  )
  const cards = guideFor(identifyBoss(f)?.encounter ?? f.encounter)?.mechanics ?? []
  const asked = new Set(cards.filter((c) => c.tags?.includes('dispel')).flatMap((c) => c.ids ?? []))
  const wanted = new Set(dispels.map((e) => e.extraId!))
  const deaths = new Map<string, number[]>()
  for (const { dst, t } of r.deaths) deaths.set(dst, [...(deaths.get(dst) ?? []), t])
  const rows = new Map<number, DispelRow>()
  const row = (id: number, spell: string) => {
    let found = rows.get(id)
    if (!found) {
      const kind = effects.get(id)?.kind
      found = {
        id,
        spell,
        ...(kind && { kind }),
        carried: carriedFirst(id),
        entries: [],
        done: 0,
        left: {},
        missed: 0,
      }
      rows.set(id, found)
    }
    return found
  }
  const spans = spansFor(f)
  const paired = new Set<LogEvent>()
  for (const s of spans) {
    const { spellId: id, spell, dst } = s.begin
    if (!id || s.aura !== 'debuff' || !contributor(r, dst)) continue
    const effect = effects.get(id)
    if (!wanted.has(id) && !(effect && asked.has(id))) continue
    const by = dispels.find(
      (e) => e.dst === dst && e.extraId === id && Math.abs(e.t - s.last) <= near && !paired.has(e),
    )
    if (by) paired.add(by)
    const cure = effect && steady[effect.kind]
    const cured = () =>
      spans.some(
        (x) =>
          x.begin.spellId === cure &&
          x.begin.dst === dst &&
          x.first <= s.last + near &&
          x.last >= s.last - near,
      )
    const length = s.last - s.first
    let end: DispelEnd = 'gone'
    if (by) end = 'dispelled'
    else if (deaths.get(dst)?.some((t) => Math.abs(t - s.last) <= near)) end = 'dead'
    else if (s.missingEnd) end = 'open'
    else if (effect?.seconds && length >= effect.seconds - 0.5) end = 'expired'
    else if (cure && cured()) end = 'dispelled'
    const entry: DispelEntry = { who: dst, t: s.first, end }
    if (!s.missingStart) entry.wait = length
    row(id, spell).entries.push(entry)
  }
  // A dispel can take one dose of several, or its debuff has no other line.
  for (const e of dispels)
    if (!paired.has(e))
      row(e.extraId!, e.extra || '').entries.push({ who: e.dst, t: e.t, end: 'dispelled' })
  for (const line of rows.values()) {
    line.entries.sort((a, b) => a.t - b.t)
    const waits: number[] = []
    for (const { end, wait } of line.entries) {
      if (end === 'dispelled') {
        line.done++
        if (wait !== undefined) waits.push(wait)
      } else {
        line.missed++
        line.left[end] = (line.left[end] ?? 0) + 1
      }
    }
    if (!waits.length) continue
    waits.sort((a, b) => a - b)
    const half = waits.length / 2
    line.median = (waits[Math.floor(half - 0.5)] + waits[Math.floor(half)]) / 2
    line.slowest = waits.at(-1)
  }
  return [...rows.values()].sort((a, b) => b.done - a.done || b.missed - a.missed)
}
