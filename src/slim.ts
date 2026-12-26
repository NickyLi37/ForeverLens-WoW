import { bossPicture, spellPicture } from './art.ts'
import { best, bestClasses, bestItems } from './best.ts'
import { actorSubject, creatureFallback, fightSubject, type Subject } from './enemies.ts'
import { catalog, dungeonName, identifyBoss, zoneArtKey } from './catalog.ts'
import { guideFor } from './guidebook.ts'
import { item, talentBuild, talentLayout } from './loadout.ts'
import { extraIcon } from './loot.ts'
import { lootData, lootRow } from './lootData.ts'
import { mapOptions } from './maps.ts'
import { manaPicture } from './mana.ts'
import type { Fight } from './model.ts'

/** Keys of the pictures that the pages about these fights show. */
export function picturesOf(fights: Fight[]) {
  // The journal lists the drops without a boss in every instance.
  const keep = new Set(['spell/' + extraIcon])
  const places = new Set<string>()
  const items = new Set<number>()
  const known = new Map<number | string, string>()
  function spell(id?: number, name = '') {
    const key = id || name
    if (known.get(key) === name) return
    known.set(key, name)
    keep.add(spellPicture(id, name))
    const source = id && manaPicture(id)
    if (source) keep.add(source)
  }
  function portrait(foe: Subject) {
    if (foe.encounter) keep.add('boss/' + foe.encounter)
    const icon = creatureFallback(foe)
    if (icon) keep.add('spell/' + icon)
  }
  for (const f of fights) {
    portrait(fightSubject(f))
    places.add(zoneArtKey(dungeonName(f)) || '')
    keep.add('raid/' + f.mapId).add(bossPicture(f))
    for (const { id } of mapOptions(f).available) keep.add('map/' + id).add('map/' + id + '-en')
    for (const e of f.events) {
      spell(e.spellId, e.spell)
      if (e.extraId) spell(e.extraId, e.extra)
    }
    for (const e of f.restores ?? []) spell(e.spell)
    for (const e of f.mana ?? []) spell(e.spellId, e.spell)
    for (const a of f.actors) {
      if (a.kind === 'boss' || a.kind === 'enemy') portrait(actorSubject(a))
      if (a.spec) keep.add('class/' + a.spec)
      for (const x of [...(a.opening ?? []), ...(a.prep ?? [])]) spell(x.spell)
      if (a.flaskAtPull) spell(a.flaskAtPull.spell)
      for (const g of a.gear ?? []) items.add(g.id)
      for (const tab of talentBuild(a)?.tabs ?? [])
        for (const node of tab.nodes) keep.add('spell/' + node.icon)
    }
    const boss = identifyBoss(f)?.encounter ?? f.encounter
    for (const m of guideFor(boss)?.mechanics ?? []) spell(m.ids?.[0], m.name[0])
    for (const id of lootData.bosses[boss] ?? []) keep.add('spell/' + lootRow(id)?.[8])
  }
  for (const id of items) keep.add('spell/' + (item(id)?.icon ?? ''))
  for (const place of places) keep.add('zones/' + place).add('wide/' + place)
  // The overview lists every boss of the instance beside the one that was fought.
  for (const b of catalog)
    if (places.has(zoneArtKey(b.zone) || '')) keep.add('boss/' + b.encounter)
  return keep
}

// Slim reports still have the full talent and BiS navigation. Include these
// small UI icons even if no one played that class. Large 3D packs stay out.
export function reportPictures(fights: Fight[]) {
  const keep = picturesOf(fights)
  for (const spec of bestClasses) {
    keep.add('class/' + spec)
    for (const tab of talentLayout(spec, [])?.tabs ?? [])
      for (const node of tab.nodes) keep.add('spell/' + node.icon)
  }
  for (const set of best.sets)
    for (const horde of [true, false])
      for (const prep of set.prep ? [true, false] : [false])
        for (const id of bestItems(set, horde, prep)) {
          const icon = lootRow(id)?.[8] || item(id)?.icon
          if (icon) keep.add('spell/' + icon)
        }
  return keep
}
