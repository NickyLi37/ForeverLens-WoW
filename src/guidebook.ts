import raids from './guides/raids.json' with { type: 'json' }
import instances from './guides/dungeons.json' with { type: 'json' }
import references from './guides/sources.json' with { type: 'json' }
import content from './content.json' with { type: 'json' }
import type { Locale } from './locale.ts'
import type { Fight } from './model.ts'
import { hiddenFromJournal, identifyBoss } from './catalog.ts'

export const roles = ['tank', 'dps', 'heal'] as const
export type Role = (typeof roles)[number]
export const roleNames: Record<Locale, Record<Role, string>> = {
  'zh-CN': { tank: '坦克', dps: '输出', heal: '治疗' },
  'zh-TW': { tank: '坦克', dps: '傷害輸出', heal: '治療' },
  en: { tank: 'Tank', dps: 'Damage', heal: 'Healer' },
}
type Pair = [string, string]
export const mechanicTags = [
  'interrupt',
  'dispel',
  'move',
  'spread',
  'stack',
  'soak',
  'swap',
  'adds',
  'heal',
  'kite',
  'burst',
  'control',
  'defensive',
  'los',
  'positioning',
] as const
export type MechanicTag = (typeof mechanicTags)[number]
export const audiences = ['all', 'tank', 'heal', 'dps', 'melee', 'ranged'] as const
export type Audience = (typeof audiences)[number]
/** One ability worth a card: what it does and how the raid answers it. */
export type Mechanic = {
  name: Pair
  /** Spell IDs seen for this ability: cast, hit and aura. Used to find it in a pull. */
  ids?: number[]
  tags?: MechanicTag[]
  who?: Audience
  what: Pair
  how: Pair
}
/**
 * How a phase starts, worked out from one pull: exactly one of `hp`, `cast`, `time`, or `unit`
 * on its own. The first phase starts at the pull; give it a trigger only when the fight loops
 * back to it. A phase without `when` is text only and is not drawn on the timeline.
 */
export type PhaseTrigger = {
  /** Boss health percent. Starts each time a boss falls to it or below. */
  hp?: number
  /** NPC ID. With `hp`: whose health counts. Alone: starts when that unit first appears. */
  unit?: number
  /** Spell IDs. Starts when one is cast or applied, once the phase before it has been seen. */
  cast?: number | number[]
  /** Seconds from the pull. */
  time?: number | number[]
  /** With `time`: the phase comes round again every this many seconds. */
  every?: number
  /** The phase is a window this many seconds long. The phase it interrupted then resumes. */
  for?: number
  /** Once started, it runs to the end of the pull. Last phase only. */
  final?: boolean
  /** The boundary comes from written guides and was not checked against a recorded pull. */
  approx?: boolean
}
export type Phase = { name: Pair; text: Pair; when?: PhaseTrigger }
export type Advice = Record<Role, Pair> & {
  focus?: Pair[]
  /** Two to four things that wipe raids. Shown above everything else. */
  alerts?: Pair[]
  mechanics?: Mechanic[]
  phases?: Phase[]
  /** Raid setup before the pull. */
  prep?: Pair
  /** How to get to the fight, or to make it begin, where that is not obvious. What is optional comes last. */
  start?: Pair[]
  /**
   * `log`: timings and IDs match recorded pulls, or an official hotfix made since.
   * `sources`: guides only.
   */
  evidence?: 'log' | 'sources'
  /** The day this guide was last checked, if that was after `guideDate`. */
  checked?: string
  sources: string[]
  status?: 'route' | 'legacy' | 'unverified' | 'summon'
}
export const guides = { ...raids, ...instances } as unknown as Record<number, Advice>
export const links: Record<string, string> = references
/** The last day all guides were checked together. */
export const guideDate = content.guides
export function guideFor(id: number): Advice | undefined {
  return !hiddenFromJournal(id) && Object.hasOwn(guides, id) ? guides[id] : undefined
}
export function guideTerms(id: number) {
  const a = guideFor(id)
  if (!a) return ''
  return [
    ...roles.flatMap((k) => a[k]),
    ...(a.focus?.flat() || []),
    ...(a.alerts?.flat() || []),
    ...(a.mechanics?.flatMap((m) => [...m.name, ...m.what, ...m.how]) || []),
    ...(a.phases?.flatMap((p) => [...p.name, ...p.text]) || []),
    ...(a.prep || []),
    ...(a.start?.flat() || []),
  ].join(' ')
}
/** A role tab shows the cards written for that role and the ones meant for everyone. */
export function concerns(m: Mechanic, role: Role) {
  const who = m.who || 'all'
  if (who === 'all') return true
  return who === role || (role === 'dps' && (who === 'melee' || who === 'ranged'))
}
export type GuideMatch = { id: number; count: number; t: number; zh: string; en: string }
const normalized = (term?: string) => term?.trim().toLowerCase().replaceAll('’', "'")
/** `spells` are the card's IDs that appear in the pull, first seen first. */
export type MechanicUse = { count: number; t: number; spells: number[] }
/**
 * Where each mechanic card shows up in a pull, by spell ID. Index matches `mechanics`.
 * Counts the same rows the event finder lists for these IDs, whoever the log names as the
 * source: several boss debuffs are written with the afflicted player as their own source.
 */
export function mechanicUses(id: number, f?: Fight): (MechanicUse | undefined)[] {
  const advice = guideFor(id)
  if (
    !f ||
    !advice?.mechanics?.length ||
    f.result === 'pack' ||
    (f.encounter !== id && identifyBoss(f)?.encounter !== id)
  )
    return []
  const owner = new Map<number, number>()
  advice.mechanics.forEach((m, i) => m.ids?.forEach((spell) => owner.set(spell, i)))
  if (!owner.size) return []
  const uses: (MechanicUse | undefined)[] = advice.mechanics.map(() => undefined)
  for (const e of f.events) {
    // An interrupt or dispel names the enemy spell in its extra fields.
    const spell =
      e.spellId && owner.has(e.spellId)
        ? e.spellId
        : e.extraId && owner.has(e.extraId)
          ? e.extraId
          : undefined
    if (spell === undefined) continue
    const use = (uses[owner.get(spell)!] ??= { count: 0, t: e.t, spells: [] })
    use.count++
    if (!use.spells.includes(spell)) use.spells.push(spell)
  }
  return uses
}
export function matchingEvents(id: number, f?: Fight) {
  const advice = guideFor(id)
  if (
    !f ||
    !advice?.focus?.length ||
    f.result === 'pack' ||
    (f.encounter !== id && identifyBoss(f)?.encounter !== id)
  )
    return []
  const enemies = new Set(
    f.actors.filter((a) => a.kind === 'boss' || a.kind === 'enemy').map((a) => a.id),
  )
  const pairs = new Map<string, Pair>()
  for (const pair of advice.focus)
    for (const name of pair) if (name) pairs.set(normalized(name)!, pair)
  const rows = new Map<number, GuideMatch>()
  for (const e of f.events) {
    const counter = (e.kind === 'interrupt' || e.kind === 'dispel') && enemies.has(e.dst)
    const enemy = enemies.has(e.src)
    if (!counter && !enemy) continue
    const key = counter ? e.extraId : e.spellId
    const raw = counter ? e.extra : e.spell
    const pair = pairs.get(normalized(raw) || '')
    if (!key || !pair) continue
    const [zh, en] = pair
    if (!rows.has(key)) rows.set(key, { id: key, count: 0, t: e.t, zh, en: en || '#' + key })
    rows.get(key)!.count++
  }
  // Put one button per mechanic first. Related cast, hit and aura IDs
  // remain individually inspectable when the list is expanded.
  const primary: GuideMatch[] = [],
    variants: GuideMatch[] = []
  const seen = new Set<string>()
  for (const item of rows.values()) {
    const group = seen.has(item.zh) ? variants : primary
    group.push(item)
    seen.add(item.zh)
  }
  return primary.concat(variants)
}
