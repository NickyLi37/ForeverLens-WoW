// Maintainer-only refresh from the same pinned Forever client as the gear data.
// Never send player data. Normal builds use only the checked-in subset.
import { writeFile } from 'node:fs/promises'
import { table, FOREVER } from './gamedata.mjs'
import { clientCatalog, zoneArtKey } from '../src/catalog.ts'
import variants from '../src/spellVariants.json' with { type: 'json' }
import consumables from '../src/consumables.json' with { type: 'json' }
import { guides } from '../src/guidebook.ts'
import { trashPages } from '../src/trash.ts'

const languages = ['zhTW', 'deDE', 'esES', 'esMX', 'frFR', 'koKR', 'ptBR', 'ruRU']
const read = async (key, loc, field = 'Name_lang') =>
  new Map((await table(key, FOREVER, loc)).map((row) => [Number(row.ID), row[field]?.trim()]))
// Map 229 is shared. The two wings are our own grouping and need explicit qualifiers.
const tiers = {
  zhTW: ['下層', '上層'], deDE: ['unten', 'oben'], frFR: ['bas', 'haut'],
  esES: ['inferior', 'superior'], esMX: ['inferior', 'superior'],
  koKR: ['하층', '상층'], ptBR: ['inferior', 'superior'], ruRU: ['низ', 'верх'],
}
const byClient = {}
for (const locale of languages) {
  const rows = await read('DungeonEncounter', locale)
  const maps = await read('Map', locale, 'MapName_lang')
  const bosses = {}, zones = {}
  for (const x of clientCatalog) {
    const key = zoneArtKey(x.zone)
    const boss = rows.get(x.encounter)
    const map = maps.get(x.mapId)
    if (!key || !map || !boss || /[|\r\n\0]/.test(boss + map))
      throw Error('Missing or unsafe ' + locale + ' label #' + x.encounter)
    bosses[x.encounter] = boss
    zones[key] = x.mapId === 229
      ? map + (locale === 'zhTW' ? '' : ' ') + tiers[locale][Number(key === '229-upper')]
      : map
  }
  byClient[locale] = { bosses, zones, spire: maps.get(229) }
}
const write = (name, value) =>
  writeFile('src/locales/' + name + '.json', JSON.stringify(value, null, 2) + '\n')
await write('encounters', { build: FOREVER, byClient })
const cn = await read('SpellName', 'zhCN')
const tw = await read('SpellName', 'zhTW')
const us = await read('SpellName', '')
const relevant = new Set([
  ...Object.keys(variants).map(Number),
  ...Object.keys(consumables).map(Number),
  ...Object.values(guides).flatMap((g) => (g.mechanics || []).flatMap((a) => a.ids || [])),
  ...Object.values(trashPages).flatMap((page) => page.rows.flatMap((row) => row.ids)),
])
const spells = {}
for (const id of relevant) {
  if (cn.get(id) && us.get(id) && /[㐀-鿿]/.test(tw.get(id) || ''))
    spells[id] = [cn.get(id), tw.get(id), us.get(id)]
}
await write('spells', spells)
console.log(FOREVER, languages.length, 'language packs,', clientCatalog.length, 'client encounters,', Object.keys(spells).length, 'spells')
