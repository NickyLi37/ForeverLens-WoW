// Works out the drop chances both apps show: node scripts/odds.mjs [--check]
//
// These are estimates, not server probabilities. We model pools of equiprobable items,
// then use observed exceptions where documented. Sparse or missing evidence stays visible.
import { readFileSync, writeFileSync } from 'node:fs'
import { catalog } from '../src/catalog.ts'
import { lootData, lootRow } from '../src/lootData.ts'

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const counts = read('odds-counts.json').bosses

// Dungeon bosses that do not drop exactly one of their blue pieces: groups of
// [pieces, item IDs]. The group without IDs holds the gear that no other group names.
const groups = {
  // Stratholme
  473: [[1, [13378, 13379, 13383, 13384, 16682]]],
  475: [[1, [13377]], [2]],
  478: [[2]],
  479: [[1.5]],
  480: [[1.5]],
  481: [[1.5]],
  484: [
    [1, [22408, 22409, 22410, 22411, 22412]],
    [1, [16668, 16678, 16687, 16694, 16699, 16709, 16719, 16728, 16732]],
    [1],
  ],
  // Blackrock Spire. A companion like Gyth beside Rend has a list of his own.
  268: [[1, [12654]], [1]],
  3063: [[1, 'companion'], [2]],
  3068: [[2]],
  3069: [[1, [16666, 16674, 16688, 16690, 16700, 16706, 16721, 16726, 16730]], [2]],
  3070: [[2]],
  // Scholomance. Six bosses share one list, and four of them have a class piece beside it.
  2801: [[1, [16667, 16677, 16686, 16693, 16698, 16707, 16720, 16727, 16731]], [1]],
  2802: [[0.22, [16684]], [0.78]],
  2803: [[0.06, [16710]], [0.26]],
  2805: [[2]],
  2806: [[0.17]],
  2807: [[0.05, [16722]], [0.95]],
  2808: [[0.26, [16705]], [0.18]],
  2809: [[0.2]],
  2810: [[2]],
  2812: [[0.08, [16716]], [0.17]],
  2813: [[0.2]],
  // Dire Maul. The guards share greens and blues in one list.
  346: [[2]],
  349: [[2]],
  361: [[2]],
  362: [[1, 'green']],
  363: [[0]],
  364: [[1, 'green']],
  365: [[1, 'green']],
  368: [[2]],
  2792: [[1, 'green']],
  // Blackrock Depths. The arena sends one of six bosses, and one of them always has the plans.
  233: [[1, 'companion'], [1]],
  228: [[1, [11630]], [1]],
  230: [[1 / 6, [11610]], [1, 'event']],
  240: [[1, [2662, 2663, 11742]]],
  243: [[2, 'chest']],
  2790: [[2]],
  2791: [[1, [22205, 22254, 22255, 22256]]],
  // The Shaper's Terrace, and a boss that left one piece in fifteen kills
  3498: [[1.6]],
  3644: [[0]],
  // Nobody has recorded a kill of Tsu'zee or King Op, and Theldren left none of his pieces in three
  2794: [[0]],
  3504: [[0]],
  3758: [[0]],
  // Sunken Temple. The four dragons share one list.
  3583: [[2]],
  3584: [[2]],
  3585: [[0.45]],
  3586: [[0.45]],
  3587: [[0.45]],
  3588: [[0.45]],
  3589: [[1, 'companion'], [1]],
  // Maraudon, Uldaman, Zul'Farrak, Razorfen Downs, Scarlet Monastery, Deadmines
  // Theradras leaves one piece of each list in every collection we could read. Her second list
  // looks uneven in our counts, but the others lean the other way.
  429: [[1, [17713, 17714]], [1]],
  548: [[1, [9394, 9398]], [1, [9400, 9401]], [1, [9403, 9404]], [1, [9399]]],
  554: [[1, [11118]], [1]],
  600: [[1, 'companion'], [1]],
  2785: [[1.75]],
  447: [[1, [7711, 7712, 274294]], [1]],
  450: [[1, 'companion'], [1]],
  2742: [[1, 'companion'], [1]],
}
// Pieces that come less often than the rest of their list, which shares what is left: their
// part of the pieces counted. Loksey, Kresh, Antu'sul and Ukorz are also counted with 13, 10,
// 8 and 7 kills from Forever-guiden (guide.wow4ever.se, CC BY 4.0, 2026-12-22), which hold
// 6 Dog Whistles, 2 cloaks and neither sword. The swords are two halves of one item.
// Recount each time the two collections change. The third source contributes the
// additional kills above. Two rolls of a sword are separate boss observations.
function share(boss, id, extra, hits = 0) {
  const [rolled, opened, items] = counts[boss]
  return ((items[id]?.[0] ?? 0) + (items[id]?.[1] ?? 0) + hits) / (rolled + opened + extra)
}
const swords = [595, 600].reduce((n, boss, i) => n + counts[boss][2][[9379, 11086][i]].reduce((a, b) => a + b, 0), 0)
  / (15 + [595, 600].reduce((n, boss) => n + counts[boss][0] + counts[boss][1], 0))
const own = {
  587: { 273084: share(587, 273084, 10, 2) },
  595: { 9379: swords },
  600: { 11086: swords },
  // On top of the pieces of the list, so out of all kills.
  446: { 3456: share(446, 3456, 13, 6) },
  3479: { 271718: share(3479, 271718, 0) },
}
export const beside = { 446: [3456], 3479: [271718] }
// Both bosses of these fights have the shared recipes, so one kill rolls for them twice: 28 in
// 104 kills. Two of the Lost Dwarves have them as well, but 3 in 21 kills do not show it.
const twice = [450, 600]
// Three times as likely as the rest of the list that the Scholomance bosses share.
const heavy = { 23200: 3, 23201: 3 }

// Raids: epics and set tokens per kill, the same in all 193 complete kills (docs/LOOT.md).
// The Wild King has no record yet, so his items show nothing.
const zones = { 3052: [1, 0], 2981: [2, 0], 249: [2, 4] }
const raids = { 3343: [1, 2], 3346: [1, 2], 3349: [0, 0], 3485: [1, 1], 3488: [3, 0], 3490: [1, 1] }
// Each boss has one epic of item level 75. It takes the place of another one in 2 of 100 kills.
const chase = 0.02
// Shards for the door to Umbrinoth and the backpack made of Onyxia's hide.
const always = [277172, 277174, 277175, 277178, 277179, 17966]
// It starts the quest for the legendary staff, and every guide calls its chance unknown.
const unknown = [266151]

const row = (id) => lootRow(id)
const gear = (id) => row(id)[6] > 0 && [2, 4].includes(row(id)[9])
const round = (p) => Math.round(Math.min(p, 1) * 1000) / 10
const label = (boss, id) => lootData.sources[boss]?.[id]
const seen = (boss, id) => counts[boss]?.[2][id] ?? [0, 0]
const kills = (boss) => counts[boss]?.slice(0, 2) ?? [0, 0]
const sum = (list) => list.reduce((a, b) => a + b, 0)
// Retain counts and source attribution, but do not present the equal split
// for pools that fail review. The other pools on these fights still apply.
// 429 second pool: 8/3/2/12/0, 3479: 4/3/16. The BRD chest cannot be
// reconstructed from group rolls (2 of 6, 0 of 3). Only one 16722 seen.
const disputed = { 429: [1], 3479: [0], 243: [0], 2791: [0], 2807: [0] }
const bosses = catalog.filter((b) => !b.raid).map((b) => b.encounter)
const users = new Map()
for (const { encounter } of catalog)
  for (const id of lootData.bosses[encounter]) users.set(id, (users.get(id) ?? 0) + 1)
const shared = (boss, id) => label(boss, id) === 'recipe' && users.get(id) > 1

/** The groups of one boss with their items, the leftover group filled in. */
export function table(boss) {
  const rules = groups[boss] ?? [[1]]
  const alone = [...(beside[boss] ?? []), ...rules.flatMap(([, ids]) => (Array.isArray(ids) ? ids : []))]
  const rest = (kind) => lootData.bosses[boss].filter((id) => {
    const plain = ['event', 'chest', 'companion'].includes(kind) ? label(boss, id) === kind : !label(boss, id)
    const quality = row(id)[4]
    return gear(id) && plain && !alone.includes(id) && (quality === 3 || (kind === 'green' && quality === 2))
  })
  return rules
    .map(([pieces, ids]) => ({ pieces, ids: Array.isArray(ids) ? ids : rest(ids) }))
    .filter(({ ids }) => ids.length)
}
// Opened corpses miss some pieces that somebody else took first. How many, in total:
const visible = (() => {
  const parts = bosses.flatMap((boss) => table(boss).map(({ pieces, ids }) =>
    [sum(ids.map((id) => seen(boss, id)[1])), pieces * kills(boss)[1]]))
  return sum(parts.map(([n]) => n)) / sum(parts.map(([, n]) => n))
})()
/** Times seen and kills, with the opened corpses brought up to complete lists. */
function tally(pairs) {
  let times = 0
  let total = 0
  for (const [boss, id] of pairs) {
    const [rolled, opened] = kills(boss)
    times += seen(boss, id)[0] + seen(boss, id)[1] / visible
    // Groups do not roll for white items, so those lists cannot show one.
    total += (row(id)[4] > 1 ? rolled : 0) + opened
  }
  return [times, total]
}
// No guarantee from a sample, even if every corpse had one. For frequent items
// visibility correction can exceed 100%; use the observed fraction with half a
// success and half a failure. Keep the conservative rare-drop prior otherwise.
function counted(boss, id) {
  const [times, total] = tally([[boss, id]])
  if (total < 15 || times < 2) return null
  if (times > 0.5 * total) {
    const [roll, open] = seen(boss, id)
    return Math.min(0.99, (roll + open + 0.5) / (total + 1))
  }
  return (times + 0.5) / (total + 10)
}
const every = (test) => bosses.flatMap((boss) =>
  lootData.bosses[boss].filter((id) => test(boss, id)).map((id) => [boss, id]))
const pooled = (pairs) => { const [times, total] = tally(pairs); return times / total }
const rareEpic = (boss, id) => gear(id) && row(id)[4] === 4 && [undefined, 'event'].includes(label(boss, id))
const epic = pooled(every(rareEpic))
const blueprint = pooled(every((boss, id) => label(boss, id) === 'blueprint'))
// Any one of the 17 to 20 recipes that all bosses of a level share.
const recipe = tally(every(shared))[0]
  / sum(bosses.filter((boss) => lootData.bosses[boss].some((id) => shared(boss, id))).map((boss) =>
    sum(kills(boss)) * (twice.includes(boss) ? 2 : 1)))

// In Scholomance the individual class piece and the shared pool are
// separate rolls on these encounters. Use both observation types, not just
// one group's twenty-one visits. Deduplicate the denominator across items.
for (const boss of [2803, 2806, 2808, 2812]) {
  const [rolls, opened] = kills(boss)
  if (rolls + opened < 30) continue
  for (const [i, { ids }] of table(boss).entries()) {
    const hits = sum(ids.map((id) => sum(seen(boss, id))))
    if (hits < 2) continue
    groups[boss][i][0] = Math.min(1, (hits + 0.5) / (rolls + opened * visible + 1))
  }
}

function dungeon(boss) {
  const chances = new Map()
  const split = table(boss)
  for (const { pieces, ids } of split) {
    const left = pieces - sum(ids.map((id) => own[boss]?.[id] ?? 0))
    const weight = sum(ids.map((id) => (own[boss]?.[id] ? 0 : heavy[id] ?? 1)))
    for (const id of ids)
      chances.set(id, pieces ? own[boss]?.[id] ?? (left * (heavy[id] ?? 1)) / weight : null)
  }
  for (const id of lootData.bosses[boss]) {
    if (chances.has(id) || shared(boss, id)) continue
    if (['quest', 'alliance', 'horde', 'hunter', 'mount'].includes(label(boss, id))) continue
    // The tribute needs a run that spares the guards.
    if (label(boss, id) === 'tribute') { chances.set(id, null); continue }
    if (own[boss]?.[id]) chances.set(id, own[boss][id])
    else if (rareEpic(boss, id)) chances.set(id, epic)
    else if (label(boss, id) === 'blueprint') chances.set(id, blueprint)
    else chances.set(id, counted(boss, id))
  }
  const each = sum(split.map(({ pieces, ids }) => (ids.some(gear) ? pieces : 0)))
  return [each, chances]
}
function raid({ encounter: boss, mapId }) {
  const [each, tokens] = raids[boss] ?? zones[mapId]
  const chances = new Map(lootData.bosses[boss].filter((id) => always.includes(id)).map((id) => [id, 1]))
  if (!each) return [0, chances]
  for (const id of unknown) if (lootData.bosses[boss].includes(id)) chances.set(id, null)
  const list = lootData.bosses[boss].filter((id) => gear(id) && row(id)[4] === 4 && !unknown.includes(id)
    && [undefined, 'chest'].includes(label(boss, id)))
  const top = list.filter((id) => row(id)[5] === 75)
  for (const id of list) chances.set(id, top.includes(id) ? chase : (each - top.length * chase) / (list.length - top.length))
  const token = lootData.bosses[boss].filter((id) => label(boss, id) === 'token')
  for (const id of token) chances.set(id, 1 - (1 - 1 / token.length) ** tokens)
  return [each, chances]
}

export const report = { visible, epic, blueprint, recipe }
/** Pieces of gear per kill, for the tests. */
export const gearPerKill = {}
const result = {}
for (const entry of catalog) {
  const boss = entry.encounter
  const [each, chances] = entry.raid ? raid(entry) : dungeon(boss)
  // Never inherit the modal gear chance for an excluded quest, special or unknown
  // item. A pool without a single kill cannot support a dungeon estimate.
  const [rolls, opened] = kills(boss)
  const recorded = entry.raid || rolls + opened > 0
  if (!recorded) chances.clear()
  let withheld = 0
  if (disputed[boss]) {
    const pools = table(boss)
    for (const i of disputed[boss]) {
      const { ids, pieces } = pools[i]
      for (const id of ids) chances.set(id, null)
      withheld += pieces
    }
  }
  for (const id of lootData.bosses[boss]) {
    if ((!recorded || !chances.has(id)) && gear(id)) chances.set(id, null)
  }
  const recipes = lootData.bosses[boss].filter((id) => shared(boss, id)).length
  gearPerKill[boss] = recorded ? each - withheld : 0
  const attempts = twice.includes(boss) ? 2 : 1
  const rounded = [...chances].map(([id, p]) => [id, p === null ? null : round(p)])
  // The most common figure stands once for the boss, the others with their item.
  const often = new Map()
  for (const [id, p] of rounded) if (gear(id) && p !== null) often.set(p, (often.get(p) ?? 0) + 1)
  const common = [...often].sort((a, b) => b[1] - a[1])[0]?.[0]
  const own = rounded.filter(([id, p]) => (gear(id) ? p !== common : p !== null))
  result[boss] = {
    ...(common && { gear: common }),
    ...(!entry.raid && { rolls, opened }),
    ...(withheld && { uncertain: true }),
    ...(recipes && recorded && {
      recipe: round(1 - (1 - recipe) ** attempts),
      // Roll independently for one particular recipe, not an even division
      // of the probability of at least one success across both rolls.
      pattern: round(1 - (1 - recipe / recipes) ** attempts),
    }),
    ...(own.length && { items: Object.fromEntries(own) }),
  }
}
export const text = '{"licence":"CC BY-SA 4.0","bosses":{\n'
  + Object.entries(result).map(([boss, entry]) => `"${boss}":${JSON.stringify(entry)}`).join(',\n') + '\n}}\n'
export const target = new URL('../src/gear/odds.json', import.meta.url)

/** Bosses whose counts do not look like their groups, the least likely first. */
export function doubts() {
  const list = []
  for (const boss of bosses) for (const { pieces, ids } of table(boss)) {
    if (!pieces || !sum(kills(boss))) continue
    const [rolls] = kills(boss)
    const rolled = sum(ids.map((id) => seen(boss, id)[0]))
    if (Math.abs(rolled - pieces * rolls) >= Math.max(1.5, 0.15 * pieces * rolls))
      list.push([3, `${boss}: ${rolled} pieces in ${rolls} group rolls, the rule says ${(pieces * rolls).toFixed(1)}`])
    const times = ids.map((id) => sum(seen(boss, id)))
    const all = sum(times)
    if (!all || ids.length < 2) continue
    const chances = dungeon(boss)[1]
    const chi = sum(ids.map((id, i) => { const due = (all * chances.get(id)) / pieces; return (times[i] - due) ** 2 / due }))
    // Wilson and Hilferty: chi-square as a normal deviate.
    const free = 2 / (9 * (ids.length - 1))
    const z = (Math.cbrt(chi / (ids.length - 1)) - 1 + free) / Math.sqrt(free)
    if (z > 3) list.push([z, `${boss}: ${ids.map((id, i) => `${row(id)[2]} ${times[i]}`).join(', ')}`])
  }
  return list.sort((a, b) => b[0] - a[0]).map(([, line]) => line)
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] !== '--check') writeFileSync(target, text)
  else if (readFileSync(target, 'utf8') !== text) throw Error('src/gear/odds.json is out of date: node scripts/odds.mjs')
  for (const [name, value] of Object.entries(report)) console.log(name.padEnd(10), (value * 100).toFixed(1) + ' %')
  for (const line of doubts()) console.log('? ' + line)
}
