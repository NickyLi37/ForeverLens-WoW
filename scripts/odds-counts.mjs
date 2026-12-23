// Keeps what two open collections of loot records saw at our dungeon bosses, as the
// evidence for the drop chances. Clone both, then:
//   node scripts/odds-counts.mjs <eg-link-output-wowf> <DropTables>
// The result is adapted from CC BY-SA 4.0 data and stays under that licence (see NOTICE).
import { execFileSync } from 'node:child_process'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { catalog } from '../src/catalog.ts'
import { lootData } from '../src/lootData.ts'

const [eg, tables] = process.argv.slice(2)
if (!tables) throw Error('Usage: node scripts/odds-counts.mjs <eg-link-output-wowf> <DropTables>')
const load = (...path) => JSON.parse(readFileSync(path.join('/'), 'utf8'))
const commit = (repo) => execFileSync('git', ['-C', repo, 'log', '-1', '--format=%h %cs']).toString().trim()

// Fights with several corpses. `each`: all of them lie there after one kill.
const corpses = {
  230: { npcs: [9027, 9028, 9029, 9030, 9031, 9032] },
  233: { npcs: [9041, 9042], each: true },
  450: { npcs: [3976, 3977], each: true },
  478: { npcs: [10812, 10813] },
  548: { npcs: [6906, 6907, 6908], each: true },
  600: { npcs: [7267, 7797], each: true },
  2742: { npcs: [642, 643], each: true },
  2791: { npcs: [9476] },
  3063: { npcs: [10429, 10339], each: true },
  3495: { npcs: [261316] },
  3499: { npcs: [261811] },
  3583: { npcs: [8440] },
  3589: { npcs: [5710, 5711], each: true },
}
const resets = load(tables, 'data/loot-resets.json').mobs
const { mobs } = load(tables, 'data/shared.json')
// One import comes from the beta. Those kills say nothing about today's loot.
const beta = load(tables, 'data/imports/blackthornes-mit.json').result.sources['blackthornes-mit'].mobs
const bosses = {}
for (const { encounter, npc, raid } of catalog)
  if (!raid) bosses[encounter] = {
    rolled: 0, opened: 0, items: {}, known: new Set(lootData.bosses[encounter]),
    npcs: corpses[encounter]?.npcs ?? (npc ? [npc] : []),
  }
const add = (boss, id, times, column) => {
  if (boss.known.has(id)) (boss.items[id] ??= [0, 0])[column] += times
}
// Complete lists: every item of uncommon quality or better that a group rolled for.
for (const file of globSync(eg + '/data/wowf/*/loot.json').sort()) {
  const { meta, rolls = {} } = load(file)
  for (const [key, roll] of Object.entries(rolls)) {
    const boss = bosses[/^encounter:(\d+)\|threshold:2$/.exec(key)?.[1]]
    const since = boss?.npcs.map((id) => resets[id]?.since ?? '').sort().at(-1) ?? ''
    if (!boss || (since && (meta.collectedOn?.first ?? '') < since)) continue
    boss.rolled += roll.kills + (roll.unconfirmed ?? 0)
    for (const [id, item] of Object.entries(roll.items ?? {})) add(boss, +id, item.drops, 0)
  }
}
// Opened corpses. A few pieces can be missing here, when somebody else had looted first.
for (const [encounter, boss] of Object.entries(bosses)) {
  const kills = boss.npcs.map((id) => {
    let opened = 0
    for (const [mob, sign] of [[mobs[id], 1], [beta[id], -1]])
      for (const bucket of Object.values(mob?.buckets ?? {})) {
        opened += sign * (bucket.opened ?? 0)
        for (const [item, seen] of Object.entries(bucket.items)) add(boss, +item, sign * seen.drops, 1)
      }
    return opened
  })
  boss.opened = corpses[encounter]?.each ? Math.max(...kills) : kills.reduce((a, b) => a + b, 0)
}
const rows = Object.entries(bosses).filter(([, b]) => b.rolled + b.opened)
const result = {
  licence: 'CC BY-SA 4.0',
  sources: [
    { name: 'Data from Efficient Games (https://efficient.games), EG Link', url: 'https://github.com/JIVESCORP/eg-link-output-wowf', licence: 'CC BY 4.0', commit: commit(eg) },
    { name: 'Forever Drop Tables contributors', url: 'https://github.com/valcheffnet/DropTables', licence: 'CC BY-SA 4.0', commit: commit(tables) },
    { name: 'Data from Everloot, imported by Drop Tables', url: 'https://everloot.app', licence: 'CC BY-SA 4.0' },
  ],
  bosses: Object.fromEntries(rows.map(([id, b]) => [id, [b.rolled, b.opened, b.items]])),
}
const { bosses: list, ...head } = result
writeFileSync(
  new URL('odds-counts.json', import.meta.url),
  JSON.stringify(head, null, 1).slice(0, -2) + ',\n "bosses": {\n'
    + Object.entries(list).map(([id, boss]) => `  "${id}": ${JSON.stringify(boss)}`).join(',\n') + '\n }\n}\n',
)
const sum = (column) => rows.reduce((n, [, b]) => n + b[column], 0)
console.log(`${rows.length} bosses, ${sum('rolled')} group rolls, ${sum('opened')} corpses`)
