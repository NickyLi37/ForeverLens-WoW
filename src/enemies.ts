import data from './gear/units.json' with { type: 'json' }
import { identifyBoss, encounterEntry, hiddenFromJournal, hiddenJournalName } from './catalog.ts'
import type { Actor, Fight } from './model.ts'

const encounters: Record<number, number> = data.encounters
const units: Record<number, number[]> = data.units
const icons: Record<number, string> = data.icons
const labels = new Map<string, number>()
const bosses = new Map<number, number>()
const key = (s: string) => s.normalize('NFKC').toLowerCase().replaceAll('’', "'").replaceAll('‧', '·')
  .replace(/^\s*\(!\)\s*|\s+|\(\d+\)$|\[\d+\]$|#\d+$/gu, '')
function remember(id: number, s: string) {
  const name = key(s)
  if (!labels.has(name)) labels.set(name, id)
  else if (labels.get(name) !== id) labels.set(name, 0)
}
for (const [id, names] of Object.entries(data.aliases))
  for (const s of names) remember(+id, s)
for (const [id, name] of data.names) remember(+id, String(name))
for (const [id, npc] of Object.entries(encounters))
  bosses.set(npc, bosses.has(npc) ? 0 : Number(id))

export function creatureID(guid: string) {
  const id = /^(?:Creature|Vehicle)-\d+-\d+-\d+-\d+-(\d+)-/.exec(guid)?.[1]
  return id && Number.isSafeInteger(+id) && +id > 0 && +id <= 0x7fffffff ? +id : 0
}

export type Subject = { npc: number; display: number; encounter: number; family: number; kind: number }
export function subject(npc: number, encounter?: number): Subject {
  const [display = 0, kind = 0, family = 0] = units[npc] ?? []
  return { npc, display, encounter: encounter || bosses.get(npc) || 0, kind, family }
}
export function encounterSubject(encounter: number) {
  const id = encounterEntry(encounter)?.encounter || encounter
  return subject(encounters[id] || 0, id)
}
const cached = new WeakMap<Fight, Subject>()
export function actorSubject(actor: Actor) {
  if (actor.kind !== 'enemy' && actor.kind !== 'boss') return subject(0)
  const id = creatureID(actor.id)
  if (id || /^(Player|Pet|GameObject)-/.test(actor.id)) return subject(id)
  return subject(labels.get(key(actor.name)) || 0)
}

// Do not change encounter attribution. A trash pack can have a representative
// portrait without becoming a boss pull. Sum damage across GUIDs of one species.
export function fightSubject(f: Fight): Subject {
  const prior = cached.get(f)
  if (prior) return prior
  if (hiddenFromJournal(f.encounter) || hiddenJournalName(f.name)) return subject(0)
  // A new encounter can reuse a previous boss name. Never borrow the
  // portrait of an unrelated encounter on the strength of that name alone.
  const unlisted = !!f.encounter && !encounterEntry(f.encounter)
  const boss = !unlisted && identifyBoss(f)
  if (boss) return encounterSubject(boss.encounter)
  // The parser titles a multi-target pack after an individual enemy.
  // Keep the picture and that title together, including identical-HP ties.
  const name = key(f.name.replace(/ 等 \d+ 个目标$/, ''))
  const targets = new Map<string, number>(), scores = new Map<number, number>(), exact = new Set<number>()
  for (const a of f.actors) {
    if (a.kind !== 'enemy' && a.kind !== 'boss') continue
    const npc = creatureID(a.id)
    if (!npc) continue
    targets.set(a.id, npc)
    scores.set(npc, 0)
    if (name && key(a.name) === name) exact.add(npc)
  }
  // An unlisted encounter can have a high-damage add. The parser also
  // marks its largest enemy as boss when no name matches, so that flag
  // alone is never enough to identify a new boss.
  if (f.result !== 'pack' && !exact.size) return subject(unlisted ? 0 : labels.get(name) || 0)
  if (scores.size > 1) {
    for (const e of f.events) {
      if (e.kind !== 'damage' || !e.amount || e.amount <= 0) continue
      const npc = targets.get(e.dst)
      if (npc) scores.set(npc, scores.get(npc)! + e.amount)
    }
  }
  let best = 0, amount = -1
  for (const [npc, score] of scores) {
    if (exact.size && !exact.has(npc)) continue
    if (score > amount) { best = npc; amount = score }
    else if (score === amount) best = 0
  }
  const named = unlisted ? 0 : labels.get(name)
  let result = subject(best || (!scores.size || (named && scores.has(named)) ? named : 0) || 0)
  if (!unlisted && !result.npc && !scores.size) {
    const alias = identifyBoss({ result: 'partial', encounter: 0, mapId: f.mapId, name: f.name.replace(/ 等 \d+ 个目标$/, '') })
    if (alias) result = encounterSubject(alias.encounter)
  }
  cached.set(f, result)
  return result
}
const families: Record<number, string> = {
  1: 'wolf', 2: 'cat', 3: 'spider', 4: 'bear', 5: 'boar', 6: 'crocolisk',
  7: 'vulture', 8: 'crab', 9: 'gorilla', 11: 'raptor', 12: 'tallstrider', 20: 'scorpid',
  21: 'turtle', 24: 'bat', 25: 'hyena', 26: 'owl', 27: 'windserpent',
}
const kinds: Record<number, string> = {
  1: 'ability_hunter_beastcall', 2: 'achievement_dungeon_coablackdragonflight',
  3: 'spell_shadow_summonfelguard', 4: 'achievement_raidprimalist_windelemental',
  5: 'ability_warstomp', 6: 'spell_shadow_raisedead', 7: 'ability_tracking',
  8: 'ability_hunter_beastcall', 9: 'inv_misc_gear_01', 11: 'spell_nature_guardianward',
  12: 'ability_tracking',
}
export function creatureFallback(enemy: Subject) {
  if (icons[enemy.npc]) return icons[enemy.npc]
  const family = families[enemy.family]
  return family ? 'ability_hunter_pet_' + family : kinds[enemy.kind] || ''
}
