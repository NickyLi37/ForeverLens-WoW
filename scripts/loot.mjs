// Static inputs only. Fresh clients and installed addons need no database service.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { catalog, clientCatalog, hiddenFromJournal, zoneArtKey } from '../src/catalog.ts'
import { lootData, zoneKinds } from '../src/lootData.ts'
import { provisionalLootName } from '../src/lootCache.ts'
import { lootFacts } from '../src/lootDetails.ts'
import { best, roleNumber, wantedBy } from '../src/best.ts'
import languages from '../src/gear/lootLocales.json' with { type: 'json' }
import worn from '../src/gear/items.json' with { type: 'json' }
import sources from './loot-sources.json' with { type: 'json' }

const q = JSON.stringify
const keys = (obj) => Object.keys(obj).map(Number).sort((a, b) => a - b)
const locales = ['deDE', 'frFR', 'esES', 'esMX', 'koKR', 'ptBR', 'ruRU']
const positive = (id) => Number.isSafeInteger(id) && id > 0
// Vendors sell these plans and patterns for 30 Merchant's Favor. Item databases also file them
// under dungeon bosses, which do not drop them.
const vendor = [[251360, 251364], [251375, 251384], [252777, 252782], [252798, 252803], [252820, 252825],
  // A belt from Pix Xizzix in Booty Bay. AllTheThings files it under Ancient of Decay.
  [272403, 272403]]
// They drop from creatures all over the world, whatever a database files them under.
const world = new Set([1447, 4062, 7495, 7556, 8144, 8157, 9973, 10110, 10167, 10193, 12728, 12978, 12992, 14270,
  14448, 14660, 14666, 14787, 14794, 14840, 14904, 14907, 14922, 14948, 14960, 15166, 15373, 15637, 15642, 15964, 287070])
const categories = new Set(['token', 'tribute', 'event', 'companion', 'chest', 'quest', 'alliance', 'horde',
  'hunter', 'hordeOnly', 'hunterBook', 'shard', 'mount', 'blueprint', 'recipe', 'book', 'key', 'other'])
const evidence = /^[FWRMCSQDETA]+$/
// The raid epics have these numbers. The exceptions do not drop: crafted pieces, a quest reward,
// PvP gear and the sets that tokens buy.
const raidEpics = [276000, 281999]
const notDropped = [[276538, 276541], [276786, 276786], [278157, 278158], [278468, 278469], [279246, 279273],
  [280450, 280455], [280872, 281003]]
function name(text, id) {
  assert.ok(typeof text === 'string' && text.trim() === text && text.length > 0, 'Missing name ' + id)
  assert.doesNotMatch(text, /[\x00-\x1f\x7f|<>\\]|https?:|^\[|^#|^UNUSED/i, String(id))
}
export function validateLoot(data = lootData, refs = sources, localized = languages) {
  const artwork = JSON.parse(readFileSync(new URL('../art/manifest.json', import.meta.url)))
  assert.equal(data.build, '1.60.1.71619')
  assert.equal(data.build, refs.build)
  assert.equal(data.date, refs.date)
  assert.match(refs.cache, /^[0-9a-f]{64}$/)
  assert.deepEqual(keys(data.bosses), clientCatalog.map((b) => b.encounter).sort((a, b) => a - b))
  assert.deepEqual(keys(refs.bosses), keys(data.bosses))
  assert.deepEqual(Object.keys(localized).sort(), [...locales].sort())
  assert.deepEqual(Object.keys(refs.locales).sort(), [...locales].sort())
  const ids = new Set(), seen = new Set(), icons = new Map()
  let prev = 0, links = 0
  for (const row of data.items) {
    const [id, zh, en, tw, quality, level, slot, file, key, kind, sub] = row
    assert.ok(positive(id) && id > prev, 'Unsorted or duplicate item ' + id)
    prev = id
    assert.ok(!vendor.some(([from, to]) => id >= from && id <= to), 'Sold by a vendor ' + id)
    assert.ok(!world.has(id), 'World drop ' + id)
    assert.equal(row.length, 11)
    assert.equal(refs.items[id]?.length, 3, 'Missing language references ' + id)
    for (const [i, text] of [zh, en, tw].entries()) {
      const [origin, record] = refs.items[id][i]
      if (origin === 'u') {
        assert.ok(i !== 1 && text === null && record === 0, 'Unverified name ' + id)
        continue
      }
      assert.ok((origin === 'b' && record === 0)
        || (i === 1 && origin === 'd' && positive(record))
        || (i !== 1 && ['n', 's', 'r'].includes(origin) && positive(record))
        || (i !== 1 && ['c', 't'].includes(origin) && record === id)
        || (i === 0 && ['w', 'g'].includes(origin) && record === id), 'Bad reference ' + id)
      name(text, id)
      if (i !== 1) assert.match(text, /\p{Script=Han}/u, String(id))
    }
    assert.doesNotMatch(en, /\p{Script=Han}/u, String(id))
    assert.ok([quality, level, slot, kind, sub].every((v) => Number.isInteger(v) && v >= 0))
    assert.ok(quality <= 7 && slot <= 28 && positive(file), 'Invalid item attributes ' + id)
    assert.match(key, /^[a-z0-9_-]+$/)
    const asset = 'spell/' + key
    assert.ok(Object.hasOwn(artwork.urls, asset), 'Missing item image ' + id + ' ' + key)
    if (artwork.textures[asset]) assert.equal(artwork.textures[asset], file, 'FileDataID ' + id)
    if (icons.has(file)) assert.equal(icons.get(file), key, 'Inconsistent icon ' + file)
    icons.set(file, key)
    ids.add(id)
  }
  assert.deepEqual(keys(refs.items), [...ids])
  for (const [code, dict] of Object.entries(localized)) {
    const receipt = refs.locales[code]
    assert.equal(receipt.length, data.items.length)
    assert.match(receipt, /^[bnsrctu]+$/)
    data.items.forEach(([id], i) => {
      assert.equal(Object.hasOwn(dict, id), receipt[i] !== 'u', code + ' missing name ' + id)
    })
    for (const [id, text] of Object.entries(dict)) {
      assert.ok(ids.has(+id), code + ' unknown item ' + id)
      name(text, id)
    }
  }
  for (const boss of clientCatalog) {
    const id = boss.encounter
    const list = data.bosses[id]
    assert.equal(new Set(list).size, list.length, 'Duplicate loot for ' + id)
    assert.deepEqual(keys(refs.bosses[id]), [...list].sort((a, b) => a - b))
    for (const item of list) {
      assert.ok(ids.has(item), 'Undeclared item ' + item + ' for ' + id)
      assert.match(refs.bosses[id][item], evidence)
      seen.add(item)
      links++
    }
  }
  for (const id of keys(refs.notes)) for (const item of keys(refs.notes[id]))
    assert.ok(data.bosses[id]?.includes(item), 'Note on an unlinked item ' + item)
  for (const id of keys(data.sources)) for (const key of keys(data.sources[id])) {
    assert.ok(data.bosses[id]?.includes(key), 'Unlinked loot category ' + key)
    assert.ok(categories.has(data.sources[id][key]), 'Unknown reward type for ' + key)
    // AllTheThings has its lists of shared recipes from Wowhead, so a player must have seen the recipe.
    assert.ok(data.sources[id][key] !== 'recipe' || refs.bosses[id][key] !== 'A', 'Unseen recipe ' + key + ' for ' + id)
  }
  const instances = new Set(catalog.map((b) => zoneArtKey(b.zone)))
  const teach = new Set(data.items.filter((row) => row[9] === 9).map(([id]) => id))
  let placed = 0, taught = 0
  assert.deepEqual(Object.keys(refs.zones), Object.keys(data.zones))
  for (const [zone, rows] of Object.entries(data.zones)) {
    assert.ok(instances.has(zone) && rows.length, 'Unknown instance ' + zone)
    assert.equal(refs.zones[zone].length, rows.length)
    // Within a kind, what nobody in particular drops comes first.
    const ranks = rows.map((row) => zoneKinds.indexOf(row.kind) + (row.name ? .5 : 0))
    assert.ok(ranks.every((rank, i) => rank >= (ranks[i - 1] ?? 0)), 'Unsorted kinds in ' + zone)
    const list = rows.flatMap((row) => row.items)
    assert.equal(new Set(list).size, list.length, 'Duplicate loot in ' + zone)
    rows.forEach(({ kind, npc, object, name: label, items, recipes = [] }, i) => {
      const [codes, proof] = refs.zones[zone][i]
      const at = zone + ' ' + (npc ?? object ?? kind)
      const somebody = kind === 'rare' || kind === 'elite' || (kind === 'trash' && npc !== undefined)
      assert.ok(positive(npc) === somebody && positive(object) === (kind === 'chest'), 'Source of ' + at)
      assert.equal(label?.length ?? 0, npc || object ? 3 : 0, 'Name of ' + at)
      assert.equal(codes.length, label?.length ?? 0)
      label?.forEach((text, lang) => {
        assert.ok((lang === 1 ? 'Et' : 'wctu').includes(codes[lang]))
        assert.equal(text === null, codes[lang] === 'u', at)
        if (text === null) return
        name(text, at)
        assert.equal(/\p{Script=Han}/u.test(text), lang !== 1, at)
      })
      // Creatures of one instance may share recipes, but no other drop.
      const own = [...items, ...recipes]
      assert.ok(own.length, 'No loot for ' + at)
      assert.ok(recipes.every((item) => npc && teach.has(item) && !list.includes(item)), 'Shared recipes of ' + at)
      assert.deepEqual(keys(proof), own.sort((a, b) => a - b))
      for (const item of own) {
        assert.ok(ids.has(item), 'Undeclared item ' + item + ' for ' + at)
        assert.match(proof[item], evidence)
        assert.ok(proof[item] !== 'A' || (kind !== 'trash' && items.includes(item)), 'Unseen drop ' + item + ' for ' + at)
        seen.add(item)
      }
      placed += items.length
      taught += recipes.length
    })
  }
  assert.equal(ids.size, seen.size, 'Orphaned item')
  return { items: ids.size, icons: icons.size, links,
    encounters: Object.values(data.bosses).filter((v) => v.length).length,
    groups: Object.keys(data.zones).length, grouped: placed, recipes: taught }
}
/** Worn epics with a raid number that no boss and no group has. A new one is a drop we missed, or an exception. */
export function epicsWithoutSource(data = lootData) {
  const known = new Set(data.items.map(([id]) => id))
  const within = (id) => ([from, to]) => id >= from && id <= to
  return worn.items.filter(([id, , , quality]) =>
    quality === 4 && within(id)(raidEpics) && !known.has(id) && !notDropped.some(within(id)))
}
// The game owns its native tooltip. The offline viewer must resolve every
// reference without a network request or any HTML supplied by a database.
export function validateDetails(data = lootFacts) {
  assert.equal(data.build, lootData.build)
  assert.deepEqual(keys(data.items), lootData.items.map(([id]) => id))
  const effects = new Set(), sets = new Set(), limits = new Set()
  let gear = 0, weapons = 0, shields = 0, setItems = 0
  function translated(labels, id) {
    assert.equal(labels.length, 3, String(id))
    labels.forEach((text, i) => {
      name(text, id)
      assert.doesNotMatch(text, i === 1 ? /[\u3400-\u9fff]/ : /[A-Za-z]/, String(id))
    })
  }
  for (const [id, , , , , , slot, , , kind] of lootData.items) {
    const row = data.items[id]
    assert.ok(row && Object.keys(row).length, 'Missing tooltip ' + id)
    if (slot && (kind === 2 || kind === 4)) {
      gear++
      assert.ok(row.weapon || row.armor || row.effects?.length || row.random || Object.keys(row.stats ?? {}).length, String(id))
    }
    assert.equal(!!row.weapon, kind === 2, 'Weapon stats ' + id)
    assert.equal(!!row.block, slot === 14, 'Shield block ' + id)
    assert.equal(row.ammoDps != null, kind === 6, 'Projectile damage ' + id)
    if (kind === 6) assert.ok(Number.isFinite(row.ammoDps) && row.ammoDps > 0, String(id))
    if (row.weaponModifier != null) assert.ok(row.weapon && Number.isFinite(row.weaponModifier), String(id))
    if (row.weapon) {
      const [low, high, speed, dps] = row.weapon
      assert.ok(positive(low) && high >= low && positive(high) && speed > 0, String(id))
      // Three weapons retain a fraction of ItemSparse.QualityModifier in
      // their tooltip DPS even though their displayed damage is integral.
      const shift = (row.weaponModifier ?? 0) * speed
      const total = low + high + (shift - Math.round(shift))
      assert.ok(Math.abs(total / 2 / speed - dps) < .00501, 'Rounded DPS for ' + id)
      weapons++
    }
    if (row.block) shields++
    for (const [key, value] of Object.entries(row.stats ?? {})) {
      assert.ok(Number.isFinite(value) && value !== 0, 'Stat ' + key + ' on ' + id)
    }
    for (const [trigger, spell, cd, charges] of row.effects ?? []) {
      assert.ok([0, 1, 2].includes(trigger) && positive(spell) && Number.isSafeInteger(cd) && cd >= 0, String(id))
      assert.ok(charges == null || positive(charges), String(id))
      effects.add(spell)
    }
    if (row.set != null) {
      assert.ok(positive(row.set), 'Set ID for ' + id)
      sets.add(row.set)
      setItems++
    }
    if (row.limit) limits.add(row.limit)
  }
  for (const [referenced, table] of [[sets, data.sets], [effects, data.descriptions], [limits, data.limits]]) {
    assert.deepEqual([...referenced].sort((a,b) => a - b), keys(table))
  }
  for (const id of limits) translated(data.limits[id], id)
  for (const id of effects) translated(data.descriptions[id], id)
  for (const id of sets) {
    const set = data.sets[id]
    translated(set.name, id)
    let prev = 0
    assert.ok(positive(set.count) && set.bonuses.length)
    for (const [pieces, ...labels] of set.bonuses) {
      assert.ok(positive(pieces) && pieces > prev && pieces <= set.count, 'Set bonus ' + id)
      translated(labels, id)
      prev = pieces
    }
  }
  return { gear, weapons, shields, sets: sets.size, setItems, effects: effects.size }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const totals = validateLoot()
  const main = Object.fromEntries(['zhCN', 'enUS', 'zhTW'].map((code, i) =>
    [code, lootData.items.filter((row) => row[i + 1]).length]))
  const extra = Object.fromEntries(locales.map((key) => [key, keys(languages[key]).length]))
  console.log('WoW Forever', lootData.build, totals)
  console.log('Tooltip coverage', validateDetails())
  console.log('Offline item names', { ...main, ...extra })
  const missing = epicsWithoutSource()
  console.log('Worn raid epics without a source', missing.length)
  for (const [id, zh, en] of missing) console.log(' ', id, zh, en)
}
export function lootLua() {
  validateLoot()
  const lines = [
    '-- Generated by addon-catalog.mjs from the shared WoW Forever ' + lootData.build + ' journal.',
    'local F = ForeverLensCore',
    'if not F or not F.active then return end',
    'local function word(cn,en,tw)',
    '    if F.locale == "zhCN" then return cn elseif F.locale == "zhTW" then return tw else return en end',
    'end',
    'F.provisional = {',
    ...lootData.items
      .filter((row) => !row[1] || !row[3])
      .map(([id]) =>
        '    [' +
        id +
        ']=word(' +
        (['zh-CN', 'en', 'zh-TW'].map((l) => q(provisionalLootName(id, l) ?? '')).join(',')) +
        '),',
      ),
    '}',
    'F.loot = {',
  ]
  for (const [id, list] of Object.entries(lootData.bosses)) {
    if (hiddenFromJournal(+id)) continue
    lines.push('    [' + id + ']={' + list.join(',') + '},')
  }
  // Only the recipes that several bosses share fold into one row, so a boss's own is a "plan".
  const users = Object.values(lootData.bosses).flat()
  const shared = new Set(users.filter((id, i) => users.indexOf(id) !== i))
  lines.push('}', 'F.lootSource = {')
  for (const [id, tags] of Object.entries(lootData.sources)) {
    if (hiddenFromJournal(+id)) continue
    const items = Object.entries(tags).map(([item, tag]) =>
      '[' + item + ']=' + q(tag === 'recipe' && !shared.has(+item) ? 'plan' : tag))
    lines.push('    [' + id + ']={' + items.join(',') + '},')
  }
  lines.push('}',
    '-- What no encounter drops, keyed like F.zones. name is nil in a language without a verified one.',
    '-- Creatures may share recipes with the bosses. items can be empty then.',
    'local function from(kind, items, id, cn, en, tw, recipes)',
    '    local name',
    '    if F.locale == "zhCN" then name = cn elseif F.locale == "zhTW" then name = tw',
    '    elseif F.locale == "enUS" then name = en end',
    '    return {kind=kind, items=items, recipes=recipes, name=name, en=en, [kind == "chest" and "object" or "npc"]=id}',
    'end',
    'F.zoneLoot = {')
  for (const [zone, rows] of Object.entries(lootData.zones)) {
    lines.push('    [' + q(zone) + ']={')
    for (const { kind, npc, object, name: label, items, recipes } of rows) {
      const who = label ? [npc ?? object, ...label.map((text) => text ? q(text) : 'nil')] : []
      if (recipes) who.push('{' + recipes.join(',') + '}')
      lines.push('        from(' + [q(kind), '{' + items.join(',') + '}', ...who].join(',') + '),')
    }
    lines.push('    },')
  }
  lines.push('}', 'F.items = {')
  for (const [id, cn, en, tw, quality, level, slot, file, , kind] of lootData.items) {
    const equipment = slot > 0 && (kind === 2 || kind === 4)
    const fields = [file, quality, cn ? q(cn) : 'nil', q(en), tw ? q(tw) : 'nil', 'nil', 'nil',
      equipment ? level : 0, slot]
    lines.push('    [' + id + ']={' + fields.join(',') + '},')
  }
  lines.push('}', 'local names')
  for (const code of locales) {
    lines.push('if F.locale == ' + q(code) + ' then', '    names={')
    for (const [id, text] of Object.entries(languages[code]))
      lines.push('        [' + id + ']=' + q(text) + ',')
    lines.push('    }', 'end')
  }
  lines.push('if names then for id, text in pairs(names) do F.items[id][6]=text end end')
  // The gear page with its lists is an addon of its own and may stay unloaded. The guide takes the
  // role of a talent tree from here as well.
  const waits = new Map()
  best.sets.forEach((set, i) => {
    for (const id of wantedBy(set)) waits.set(id, [...(waits.get(id) ?? []), i + 1])
  })
  lines.push('-- The gear lists: class, talent tree and role (1 tank, 2 damage, 3 healer).', 'F.gearLists = {')
  for (const { id, tab, role } of best.sets)
    lines.push('    {class=' + q(id.split('/')[0].toUpperCase()) + ',tab=' + (tab + 1) + ',role=' + roleNumber[role] + '},')
  lines.push('}', '-- The lists that wait for a drop, or for what it is exchanged for.', 'F.gearDrops = {')
  for (const [id] of lootData.items)
    if (waits.has(id)) lines.push('    [' + id + ']={' + waits.get(id).join(',') + '},')
  lines.push('}')
  return lines.join('\n') + '\n'
}
