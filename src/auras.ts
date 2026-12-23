import { auraPeriods, covered, type Span } from './insights.ts'
import type { Fight } from './model.ts'
import type { Roster } from './analysis.ts'
import { spellAlias } from './locale.ts'
import { supplyAliases } from './supplyCatalog.ts'
import { eventTextMatcher } from './playerNames.ts'

// Forever hotfix 2026-12-18. A camp aura can remain visible while a
// competing non-camp buff suppresses its bonus. These are the aura IDs,
// not the camp objects or the generic Camping state.
const campAuras = new Set([1229513, 1229519, 1229718, 1230098, 1230124, 1230164, 1230172, 1230587, 1230653])
export const campingAura = (id?: number) => id !== undefined && campAuras.has(id)

export type Effect = {
  key: string
  aura: Span['aura']
  name: string
  id?: number
  sources: Set<string>
  targets: Map<string, Span[]>
  periods: Span[]
  estimated: boolean
  longest: number
  stacks: number
}
export type LensScope = 'team' | 'boss' | 'all' | string
const index = new WeakMap<Fight, Span[]>()
/** Closed fights are immutable. Reuse intervals on camera switches and after a replay jump. */
export function spansFor(f: Fight) {
  const cached = index.get(f)
  if (cached) return cached
  const spans = auraPeriods(f)
  index.set(f, spans)
  return spans
}
export function effectsFor(f: Fight, r: Roster, scope: LensScope, query: string) {
  const rows = new Map<string, Effect>()
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const matches = eventTextMatcher(r, words)
  for (const span of spansFor(f)) {
    const { src, dst, spell: name, spellId: id } = span.begin
    const actor = r.actors.get(dst)
    if (
      scope === 'team'
        ? actor?.kind !== 'player'
        : scope === 'boss'
          ? actor?.kind !== 'boss'
          : scope !== 'all' && scope !== dst
    )
      continue
    if (words.length) {
      const text = [
        name,
        id ? '#' + id : '',
        spellAlias(name, id),
        campingAura(id) ? '露营 露營 camping' : '',
        ...(supplyAliases[id || 0] || []),
        r.name(src),
        r.name(dst),
      ]
        .join(' ')
        .toLocaleLowerCase()
      if (!words.every((w) => (/^#\d+$/.test(w) ? w === '#' + id : matches(text, w)))) continue
    }
    const key = JSON.stringify([span.aura, id || name])
    let group = rows.get(key)
    if (!group) {
      group = {
        key,
        id,
        name,
        aura: span.aura,
        periods: [],
        sources: new Set(),
        targets: new Map(),
        estimated: false,
        stacks: 0,
        longest: 0,
      }
      rows.set(key, group)
    }
    if (src) group.sources.add(src)
    const list = group.targets.get(dst) ?? []
    list.push(span)
    group.targets.set(dst, list)
    group.periods.push(span)
    group.estimated ||= span.missingEnd || span.missingStart
    group.stacks = Math.max(group.stacks, span.stacks)
  }
  for (const group of rows.values()) {
    for (const periods of group.targets.values())
      group.longest = Math.max(group.longest, covered(periods))
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.targets.size - a.targets.size ||
      b.longest - a.longest ||
      b.periods.length - a.periods.length,
  )
}
export function stackAt(span: Span, t: number) {
  if (t < span.first || t >= span.last) return 0
  let n = span.missingStart ? 0 : 1
  for (const change of span.changes || []) {
    if (change.time > t) break
    n = change.stacks
  }
  return n
}
/** Missing endpoints indicate estimated uptime and never imply a certain stack count. */
export function activeAt(spans: Span[], t: number) {
  const visible: Span[] = []
  for (const s of spans) {
    if (s.first > t) break
    if (t < s.last) visible.push(s)
  }
  return visible.sort(
    (a, b) => Number(b.aura === 'debuff') - Number(a.aura === 'debuff') || b.first - a.first,
  )
}
export function intervalsByMember(effect: Effect, r: Roster, includeUnseen: boolean) {
  const entries = new Map(effect.targets)
  if (includeUnseen) for (const a of r.team) if (!entries.has(a.id)) entries.set(a.id, [])
  return [...entries]
    .map(([id, periods]) => ({
      id,
      periods,
      uptime: covered(periods),
      estimated: periods.some((p) => p.missingEnd || p.missingStart),
    }))
    .sort((a, b) => b.uptime - a.uptime || b.periods.length - a.periods.length)
}
