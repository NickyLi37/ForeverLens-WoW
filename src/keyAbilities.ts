import { abilityName, isMelee } from './abilityNames.ts'
import type { Roster } from './analysis.ts'
import { raidName } from './art.ts'
import { catalog, identifyBoss } from './catalog.ts'
import { guideFor, type Advice } from './guidebook.ts'
import { autoShots, type Fight, type LogEvent } from './model.ts'
import { contributor } from './playerStats.ts'
import { reviewFight, visibleFinalHit } from './reviewRules.ts'

/** What one ability of the enemies did in a fight. Its cast, its hit and its aura have numbers of
 * their own and one name. */
export type AbilityUse = {
  spell: string
  spellId?: number
  /** Every number the log has for it. */
  ids: number[]
  /** Unknown for what shows only by its hits, like an aura. */
  casts?: number
  /** Members it hit or lay on. */
  people: number
  damage: number
  /** Deaths that it dealt the last hit to. */
  deaths: number
  /** How often it was stopped. */
  kicked?: number
  /** Those of them that had not been cast yet. A channel is cast when it begins. */
  halted?: number
  /** How often it got through. Only for the casts of an enemy that was interrupted in this fight,
   * as in the review. */
  missed?: number
  /** When it came for the first time. */
  first: number
}

type Entry = AbilityUse & { hit: Set<string>; last: Map<string, number>; cast?: number }

/** Every ability of the enemies, the first one first. */
export function allAbilities(f: Fight, r: Roster, review = reviewFight(f, r)): AbilityUse[] {
  const rows = new Map<string, Entry>()
  // What lies on the ground often has no source in the log. Shadow Word: Death strikes back at its
  // caster without one too, and that is no ability of the enemies.
  const own = new Set<string>()
  for (const e of f.events)
    if (e.kind === 'cast' && r.actors.get(e.src)?.kind === 'player') own.add(e.spell)
  const enemy = ({ src, spell, spellId }: LogEvent) => {
    const kind = r.actors.get(src)?.kind
    return kind ? kind === 'boss' || kind === 'enemy' : !!spellId && !own.has(spell)
  }
  const row = (spell: string, t: number, spellId?: number) => {
    let use = rows.get(spell)
    if (!use) {
      use = { spell, ids: [], people: 0, damage: 0, deaths: 0, first: t, hit: new Set(), last: new Map() }
      rows.set(spell, use)
    }
    if (spellId && !use.ids.includes(spellId)) use.ids.push(spellId)
    return use
  }
  // What each enemy has begun and not cast yet.
  const casting = new Map<string, string>()
  for (const e of f.events) {
    if (e.kind === 'interrupt') {
      const kind = r.actors.get(e.dst)?.kind
      if (!e.extra || !contributor(r, e.src) || (kind !== 'boss' && kind !== 'enemy')) continue
      const use = row(e.extra, e.t, e.extraId)
      use.kicked = (use.kicked ?? 0) + 1
      if (casting.get(e.dst) === e.extra) use.halted = (use.halted ?? 0) + 1
      casting.delete(e.dst)
      continue
    }
    if (!e.spell || !enemy(e) || isMelee(e.spellId, e.spell) || autoShots.has(e.spellId ?? 0)) continue
    if (e.kind === 'start') casting.set(e.src, e.spell)
    else if (e.kind === 'cast' && casting.get(e.src) === e.spell) casting.delete(e.src)
    if (e.kind === 'start' || e.kind === 'cast') {
      const use = row(e.spell, e.t, e.spellId)
      use.cast ??= e.spellId
      use.casts ??= 0
      // One use can be logged once for each of its targets.
      if (e.kind === 'cast' && !(e.t - (use.last.get(e.src) ?? -Infinity) < 1)) {
        use.casts++
        use.last.set(e.src, e.t)
      }
    } else if (
      (e.kind === 'damage' || e.kind === 'debuff') &&
      !e.stackDown &&
      r.actors.get(e.dst)?.kind === 'player'
    ) {
      const use = row(e.spell, e.t, e.spellId)
      use.hit.add(e.dst)
      if (e.kind === 'damage') use.damage += e.amount ?? 0
    }
  }
  for (const packet of review.packets) {
    const hit = visibleFinalHit(packet)
    if (hit && rows.has(hit.spell)) rows.get(hit.spell)!.deaths++
  }
  for (const { start, by } of review.kicks.flat()) {
    const use = rows.get(start.spell)
    if (!use) continue
    use.kicked ??= 0
    use.missed = (use.missed ?? 0) + Number(!by)
  }
  return [...rows.values()].map(({ hit, last: _, cast, ...use }) => ({
    ...use,
    spellId: cast ?? use.ids[0],
    people: hit.size,
  }))
}

const plain = (name: string) => name.trim().toLowerCase().replaceAll('’', "'")
/** What the guide of this boss names, or for trash the guides of the whole instance. */
function named(f: Fight) {
  const zone = raidName(f)
  const guides =
    f.result === 'pack'
      ? catalog.filter((b) => b.zone === zone).map((b) => guideFor(b.encounter))
      : [guideFor(identifyBoss(f)?.encounter ?? f.encounter)]
  const names = (g?: Advice) => [...(g?.focus ?? []), ...(g?.mechanics ?? []).map((m) => m.name)]
  return new Set(guides.flatMap(names).flat().filter(Boolean).map(plain))
}

const few = 5
const most = 8
/** The abilities worth a look: what the guide names, what killed somebody and what was
 * interrupted. Up to five rows are filled with what dealt the most damage. */
export function keyAbilities(f: Fight, r: Roster, review = reviewFight(f, r)) {
  const names = named(f)
  const all = allAbilities(f, r, review)
  const listed = ({ spell, spellId }: AbilityUse) =>
    names.has(plain(spell)) || names.has(plain(abilityName(spell, spellId, 'zh-CN')))
  const chosen = new Set(
    all.filter(
      (use) =>
        use.deaths || use.kicked !== undefined || (listed(use) && (use.casts || use.people)),
    ),
  )
  for (const use of [...all].sort((a, b) => b.damage - a.damage))
    if (chosen.size < few && use.damage) chosen.add(use)
  return [...chosen]
    .sort(
      (a, b) =>
        b.deaths - a.deaths ||
        b.people - a.people ||
        (b.casts ?? 0) - (a.casts ?? 0) ||
        a.first - b.first,
    )
    .slice(0, most)
}

/** Mechanic cards say more than a table. Trash, dungeon bosses and unknown ones have none. */
export const wantsAbilities = (f: Fight) =>
  f.result === 'pack' || !guideFor(identifyBoss(f)?.encounter ?? f.encounter)?.mechanics?.length
