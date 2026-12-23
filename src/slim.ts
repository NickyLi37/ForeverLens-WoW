import { bossPicture, spellPicture } from './art.ts'
import { catalog, dungeonName, identifyBoss, zoneArtKey } from './catalog.ts'
import { guideFor } from './guidebook.ts'
import { item, talentBuild } from './loadout.ts'
import { extraIcon } from './loot.ts'
import { lootData, lootRow } from './lootData.ts'
import { mapOptions } from './maps.ts'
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
  }
  for (const f of fights) {
    places.add(zoneArtKey(dungeonName(f)) || '')
    keep.add('raid/' + f.mapId).add(bossPicture(f))
    for (const { id } of mapOptions(f).available) keep.add('map/' + id).add('map/' + id + '-en')
    for (const e of f.events) {
      spell(e.spellId, e.spell)
      if (e.extraId) spell(e.extraId, e.extra)
    }
    for (const e of f.restores ?? []) spell(e.spell)
    for (const a of f.actors) {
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
