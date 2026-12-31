// Build the offline gear, enchant and talent tables used by the loadout view, the list of
// auras that take control of a player away, used by the review, and the list of effects that
// can be dispelled with their full length, used by the dispel page.
//
//   node scripts/gamedata.mjs            read cached tables, download what is missing
//   node scripts/gamedata.mjs --icons    also fetch icons that art/ does not have yet
//
// Sources (see docs/LOADOUT.md): the Forever client tables published by wago.tools,
// the Classic Era tables for items the Forever client only receives as hotfixes, and
// the WoWSims Forever item database (MIT). Nothing here reads a combat log.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lootData, lootRow } from '../src/lootData.ts'
import hotfixes from './gear-icons.json' with { type: 'json' }

export const FOREVER = '1.60.1.71619'
export const ERA = '1.15.9.71313'
export const SIMS = 'a42b7bb5e82250186464ae97cd7f3c331a883801'
const cache = process.env.FL_GAMEDATA || '.cache/gamedata'
const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  )

async function download(url, file) {
  if (await exists(file)) return
  await mkdir(path.dirname(file), { recursive: true })
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok) throw Error(response.status + ' ' + url)
  await writeFile(file, Buffer.from(await response.arrayBuffer()))
  console.log('fetched', url)
}

/** RFC 4180 reader. Tooltips contain commas, doubled quotes and line breaks. */
export function parseCSV(text) {
  const rows = []
  let row = [],
    field = '',
    quoted = false
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (c !== '\r') field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  const head = rows.shift() || []
  return rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])))
}

export async function table(name, build = FOREVER, locale = '') {
  const file = path.join(cache, build, name + (locale ? '.' + locale : '') + '.csv')
  await download(
    'https://wago.tools/db2/' + name + '/csv?build=' + build + (locale ? '&locale=' + locale : ''),
    file,
  )
  return parseCSV(await readFile(file, 'utf8'))
}
const byId = (rows, key = 'ID') => new Map(rows.map((r) => [r[key], r]))

// ---------------------------------------------------------------- items
// InventoryType values a character can wear. Bags, ammo and quivers are left out.
const wearable = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 25, 26, 28,
])

async function buildItems() {
  const [item, sparse, sparseZh, eraSparse, eraZh, manifest, sets, setsZh, looks, appearance] =
    await Promise.all([
      table('Item'),
      table('ItemSparse'),
      table('ItemSparse', FOREVER, 'zhCN'),
      table('ItemSparse', ERA),
      table('ItemSparse', ERA, 'zhCN'),
      table('ManifestInterfaceData'),
      table('ItemSet'),
      table('ItemSet', FOREVER, 'zhCN'),
      table('ItemModifiedAppearance'),
      table('ItemAppearance'),
    ])
  const simsFile = path.join(cache, 'sims-' + SIMS + '.json')
  await download(
    'https://raw.githubusercontent.com/wowsims/forever/' + SIMS + '/assets/database/db.json',
    simsFile,
  )
  const sims = JSON.parse(await readFile(simsFile, 'utf8'))
  if (lootData.build !== FOREVER || hotfixes.build !== FOREVER)
    throw Error('Journal and loadout builds differ')
  const simsItem = new Map(sims.items.map((i) => [String(i.id), i]))
  const now = byId(sparse),
    nowZh = byId(sparseZh),
    era = byId(eraSparse),
    eraCn = byId(eraZh)
  const iconName = new Map()
  for (const r of manifest)
    if (/^interface\\icons\\?$/i.test(r.FilePath))
      iconName.set(r.ID, r.FileName.replace(/\.+blp$/i, '').toLowerCase())
  // Most rows leave Item.IconFileDataID empty and take the icon from their appearance.
  const look = byId(appearance)
  const lookIcon = new Map()
  for (const r of looks.sort((a, b) => a.OrderIndex - b.OrderIndex)) {
    const icon = look.get(r.ItemAppearanceID)?.DefaultIconFileDataID
    if (+icon && !lookIcon.has(r.ItemID)) lookIcon.set(r.ItemID, icon)
  }
  const setOf = new Map()
  const setNames = {}
  const zhSet = byId(setsZh)
  for (const s of sets) {
    const members = []
    for (let i = 0; i < 17; i++) if (+s['ItemID_' + i]) members.push(s['ItemID_' + i])
    if (members.length < 2) continue
    for (const id of members) setOf.set(id, +s.ID)
    setNames[s.ID] = [zhSet.get(s.ID)?.Name_lang || '', s.Name_lang, members.length]
  }
  const icons = []
  const iconIndex = new Map()
  const items = []
  const report = { total: 0, zh: 0, noIcon: 0, fromEra: 0, fromSims: 0 }
  const same = (a, b) => a && b && a.trim().toLowerCase() === b.trim().toLowerCase()
  // A few drops exist only as hotfixes. The client table does not have them.
  const known = byId(item)
  for (const [id, , , , , , slot, , , kind, sub] of lootData.items)
    if ((kind === 2 || kind === 4) && !known.has(String(id)))
      item.push({ ID: String(id), InventoryType: slot, ClassID: kind, SubclassID: sub })
  for (const row of item) {
    const type = +row.InventoryType
    if (!wearable.has(type)) continue
    const id = row.ID
    const a = now.get(id),
      s = simsItem.get(id),
      e = era.get(id)
    const drop = lootRow(+id)
    const en = (drop?.[2] || hotfixes.english?.[id] || a?.Display_lang || s?.name || e?.Display_lang || '').trim()
    if (!en || /^(?:Monster - Item,|Template Item$|\[?DNT\]? )/i.test(en)) continue
    // A Classic Era translation is only reused while the English name still matches.
    let zh = a ? nowZh.get(id)?.Display_lang || '' : ''
    if (!zh && e && same(e.Display_lang, en)) zh = eraCn.get(id)?.Display_lang || ''
    zh = zh.trim()
    if (zh === en || !/\p{Script=Han}/u.test(zh)) zh = ''
    // Use the same hotfix-adjusted names and appearances as the boss journal.
    if (drop) zh = drop[1] || ''
    else zh = hotfixes.names[id] || zh
    const quality = +(drop?.[4] ?? a?.OverallQualityID ?? s?.quality ?? e?.OverallQualityID ?? 1)
    const icon =
      drop?.[8] ||
      hotfixes.icons[id]?.[1] ||
      iconName.get(row.IconFileDataID) ||
      iconName.get(lookIcon.get(id)) ||
      s?.icon?.toLowerCase() ||
      ''
    let at = -1
    if (icon) {
      if (!iconIndex.has(icon)) {
        iconIndex.set(icon, icons.length)
        icons.push(icon)
      }
      at = iconIndex.get(icon)
    } else report.noIcon++
    const kind = +row.ClassID * 100 + +row.SubclassID
    // Rows are arrays so the type checker never has to model 18,000 object keys.
    const record = [+id, zh, en, quality, type, at, kind]
    const set = setOf.get(id) ?? (s?.setId || 0)
    if (set) {
      record.push(set)
      if (!setNames[set] && s?.setName) setNames[set] = ['', s.setName, 0]
    }
    items.push(record)
    report.total++
    if (zh) report.zh++
    if (!a && s) report.fromSims++
    else if (!a && e) report.fromEra++
  }
  // Only keep the sets that a listed item points at.
  items.sort((a, b) => a[0] - b[0])
  const used = new Set(items.map((r) => r[7]).filter(Boolean))
  const setRows = Object.entries(setNames)
    .filter(([id]) => used.has(+id))
    .map(([id, [zh, en, size]]) => [+id, zh, en, size])
  console.log('items', report, 'icons', icons.length, 'sets', setRows.length)
  return { icons, items, sets: setRows, sims }
}

// -------------------------------------------------------------- enchants
async function buildEnchants(sims) {
  const [en, zh] = await Promise.all([
    table('SpellItemEnchantment'),
    table('SpellItemEnchantment', FOREVER, 'zhCN'),
  ])
  const cn = byId(zh)
  const source = new Map(sims.enchants.map((e) => [String(e.effectId), e.name]))
  const fill = (text, row) =>
    text.replace(/\$k([123])/g, (_, n) => row['EffectPointsMin_' + (n - 1)] || '?').trim()
  const out = []
  for (const row of en) {
    const name = fill(row.Name_lang, row)
    if (!name) continue
    const local = fill(cn.get(row.ID)?.Name_lang || '', row)
    const labels = hotfixes.enchantLabels[row.ID] ?? [/\p{Script=Han}/u.test(local) ? local : '', name]
    out.push([+row.ID, ...labels, source.get(row.ID) || ''])
  }
  out.sort((a, b) => a[0] - b[0])
  console.log('enchants', out.length)
  return out
}

// --------------------------------------------------------------- talents
// One TraitTree per class. Three classic tabs sit side by side, four columns each.
const classTabs = {
  1491: [
    ['武器', 'Arms'],
    ['狂怒', 'Fury'],
    ['防护', 'Protection'],
  ],
  1486: [
    ['神圣', 'Holy'],
    ['防护', 'Protection'],
    ['惩戒', 'Retribution'],
  ],
  1485: [
    ['野兽控制', 'Beast Mastery'],
    ['射击', 'Marksmanship'],
    ['生存', 'Survival'],
  ],
  1488: [
    ['刺杀', 'Assassination'],
    ['战斗', 'Combat'],
    ['敏锐', 'Subtlety'],
  ],
  1487: [
    ['戒律', 'Discipline'],
    ['神圣', 'Holy'],
    ['暗影', 'Shadow'],
  ],
  1489: [
    ['元素', 'Elemental'],
    ['增强', 'Enhancement'],
    ['恢复', 'Restoration'],
  ],
  1482: [
    ['奥术', 'Arcane'],
    ['火焰', 'Fire'],
    ['冰霜', 'Frost'],
  ],
  1490: [
    ['痛苦', 'Affliction'],
    ['恶魔学识', 'Demonology'],
    ['毁灭', 'Destruction'],
  ],
  1484: [
    ['平衡', 'Balance'],
    ['野性战斗', 'Feral Combat'],
    ['恢复', 'Restoration'],
  ],
}
// SkillLineXTraitTree names one skill line of the class. The class comes from that line.
const skillClass = {
  237: 1482,
  574: 1484,
  50: 1485,
  184: 1486,
  613: 1487,
  38: 1488,
  373: 1489,
  354: 1490,
  26: 1491,
}

async function buildTalents() {
  const [nodes, entries, links, defs, edges, lines, names, namesZh, misc, manifest] =
    await Promise.all([
      table('TraitNode'),
      table('TraitNodeEntry'),
      table('TraitNodeXTraitNodeEntry'),
      table('TraitDefinition'),
      table('TraitEdge'),
      table('SkillLineXTraitTree'),
      table('SpellName'),
      table('SpellName', FOREVER, 'zhCN'),
      table('SpellMisc'),
      table('ManifestInterfaceData'),
    ])
  const entry = byId(entries),
    def = byId(defs),
    en = byId(names),
    zh = byId(namesZh)
  const iconName = new Map()
  for (const r of manifest)
    if (/^interface\\icons\\?$/i.test(r.FilePath))
      iconName.set(r.ID, r.FileName.replace(/\.+blp$/i, '').toLowerCase())
  const iconOf = new Map()
  for (const m of misc)
    if (+m.SpellIconFileDataID && !iconOf.has(m.SpellID))
      iconOf.set(m.SpellID, iconName.get(m.SpellIconFileDataID) || '')
  const first = new Map()
  for (const l of links.sort((a, b) => a._Index - b._Index))
    if (!first.has(l.TraitNodeID)) first.set(l.TraitNodeID, l.TraitNodeEntryID)
  const out = {}
  const icons = new Set()
  for (const line of lines) {
    const spec = skillClass[line.SkillLineID]
    if (!spec) throw Error('Unknown talent skill line ' + line.SkillLineID)
    const mine = nodes.filter((n) => n.TraitTreeID === line.TraitTreeID)
    const xs = [...new Set(mine.map((n) => +n.PosX))].sort((a, b) => a - b)
    const tabs = [[xs[0]]]
    for (const x of xs.slice(1))
      if (x - tabs.at(-1).at(-1) > 1000) tabs.push([x])
      else tabs.at(-1).push(x)
    if (tabs.length !== 3) throw Error('Expected three talent tabs for ' + spec)
    const top = Math.min(...mine.map((n) => +n.PosY))
    const list = []
    for (const n of mine) {
      const e = entry.get(first.get(n.ID))
      const spell = def.get(e?.TraitDefinitionID)?.SpellID
      if (!e || !+spell) continue
      const tab = tabs.findIndex((t) => t.includes(+n.PosX))
      const col = Math.round((+n.PosX - tabs[tab][0]) / 600)
      const row = Math.round((+n.PosY - top) / 600)
      const icon = iconOf.get(spell) || ''
      if (icon) icons.add(icon)
      const local = zh.get(spell)?.Name_lang || ''
      list.push([
        +n.ID,
        tab,
        row,
        col,
        +e.MaxRanks,
        +spell,
        /\p{Script=Han}/u.test(local) ? local : '',
        en.get(spell)?.Name_lang || '#' + spell,
        icon,
      ])
    }
    list.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3])
    // The client also stores return edges for Nature’s Splendor and Bestial Wrath.
    // A prerequisite can sit on the same tier, but never on a later one.
    const tiers = new Map(list.map((n) => [n[0], n[2]]))
    const arrows = edges
      .filter((e) => tiers.get(+e.LeftTraitNodeID) <= tiers.get(+e.RightTraitNodeID))
      .map((e) => [+e.LeftTraitNodeID, +e.RightTraitNodeID])
    out[spec] = { tabs: classTabs[spec], nodes: list, arrows }
  }
  console.log(
    'talents',
    Object.entries(out)
      .map(([k, v]) => k + ':' + v.nodes.length)
      .join(' '),
  )
  return { talents: out, icons: [...icons] }
}

// --------------------------------------------------------------- control
// SpellEffect aura types. A spell with several of them goes to the first kind that fits.
// 298 is only on Time Stop, 321 stops every action.
const controlTypes = {
  charm: [2, 6, 177],
  fear: [7],
  disorient: [5],
  stun: [12, 298],
  root: [26, 455, 321],
}
// Fractured Soul and Coiled Gallows. The game lets the victim cast them on himself.
const selfCast = [1269557, 1292098]

async function writeControl() {
  const auras = new Map()
  for (const e of await table('SpellEffect')) {
    // Aimed only at the caster it is part of a cast, such as a channel that holds him still.
    const own = e.ImplicitTarget_0 === '1' && !+e.ImplicitTarget_1
    if (own && !selfCast.includes(+e.SpellID)) continue
    if (!auras.has(+e.SpellID)) auras.set(+e.SpellID, new Set())
    auras.get(+e.SpellID).add(+e.EffectAura)
  }
  const lists = Object.fromEntries(Object.keys(controlTypes).map((kind) => [kind, []]))
  for (const [id, types] of [...auras].sort(([a], [b]) => a - b)) {
    const kind = Object.keys(controlTypes).find((k) => controlTypes[k].some((n) => types.has(n)))
    if (kind) lists[kind].push(id)
  }
  let text =
    '// Written by scripts/gamedata.mjs from the SpellEffect table of client build ' +
    FOREVER +
    '.\n// Auras that charm, fear, disorient, stun or root whoever they are cast on, by spell ID.\n' +
    'export const controlAuras = {\n'
  for (const [kind, ids] of Object.entries(lists)) {
    text += '  ' + kind + ': ['
    let line = ''
    for (const id of ids) {
      if (line.length + String(id).length + 6 > 100) {
        text += '\n    ' + line.trim()
        line = ''
      }
      line += id + ', '
    }
    text += '\n    ' + line.trim() + '\n  ],\n'
  }
  await writeFile('src/controlAuras.ts', text + '}\n')
  console.log('control', Object.entries(lists).map(([k, v]) => k + ':' + v.length).join(' '))
}

// --------------------------------------------------------------- dispels
// SpellCategories.DispelType. The other types cannot be removed by a member.
const dispelTypes = { magic: '1', curse: '2', disease: '3', poison: '4' }

export async function writeDispellable() {
  const lengths = byId(await table('SpellDuration'))
  const misc = new Map()
  for (const m of await table('SpellMisc')) misc.set(m.SpellID, +lengths.get(m.DurationIndex)?.Duration)
  const kinds = Object.fromEntries(Object.keys(dispelTypes).map((kind) => [kind, []]))
  for (const { SpellID: id, DispelType: type } of await table('SpellCategories')) {
    const kind = Object.keys(dispelTypes).find((k) => dispelTypes[k] === type)
    // 0 stands for an effect without an end.
    if (kind && misc.get(id)) kinds[kind].push([+id, Math.max(0, misc.get(id) / 1000)])
  }
  const lines = Object.entries(kinds).map(
    ([kind, list]) =>
      JSON.stringify(kind) +
      ':{' +
      list
        .sort(([a], [b]) => a - b)
        .map(([id, seconds]) => `"${id}":${seconds}`)
        .join(',') +
      '}',
  )
  await writeFile('src/dispellable.json', '{\n' + lines.join(',\n') + '\n}\n')
  console.log('dispellable', Object.entries(kinds).map(([k, v]) => k + ':' + v.length).join(' '))
}

// ----------------------------------------------------------------- icons
async function syncIcons(wanted, fetchMissing) {
  const file = 'art/manifest.json'
  const manifest = JSON.parse(await readFile(file, 'utf8'))
  const missing = wanted.filter((name) => !Object.hasOwn(manifest.urls, 'spell/' + name))
  if (!fetchMissing) {
    console.log('icons not in art/ yet:', missing.length, '(run with --icons to fetch)')
    return
  }
  let added = 0,
    failed = []
  const queue = [...missing]
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        if (!/^[a-z0-9_-]+$/.test(name)) {
          failed.push(name)
          continue
        }
        const url = 'https://wow.zamimg.com/images/wow/icons/large/' + name + '.jpg'
        const response = await fetch(url)
        const data = Buffer.from(await response.arrayBuffer())
        if (!response.ok || data.readUInt16BE(0) !== 0xffd8) {
          failed.push(name)
          continue
        }
        await writeFile('art/spell/' + name + '.jpg', data)
        manifest.urls['spell/' + name] = url
        added++
      }
    }),
  )
  manifest.urls = Object.fromEntries(
    Object.entries(manifest.urls).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  )
  await writeFile(file, JSON.stringify(manifest, null, 2) + '\n')
  console.log('icons added', added, 'unavailable', failed.length, failed.slice(0, 12).join(' '))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { icons, items, sets, sims } = await buildItems()
  const enchants = await buildEnchants(sims)
  const { talents, icons: talentIcons } = await buildTalents()
  await mkdir('src/gear', { recursive: true })
  const write = (name, value) => writeFile('src/gear/' + name, JSON.stringify(value) + '\n')
  await write('items.json', { build: FOREVER, icons, items, sets })
  await write('enchants.json', enchants)
  await write('talents.json', talents)
  await writeControl()
  await writeDispellable()
  await syncIcons([...new Set([...icons, ...talentIcons])], process.argv.includes('--icons'))
}
