import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { epicsWithoutSource, lootLua, validateDetails, validateLoot } from '../scripts/loot.mjs'
import { dataMark } from '../scripts/addon-data.mjs'
import sources from '../scripts/loot-sources.json' with { type: 'json' }
import { lootDetails, lootFacts } from '../src/lootDetails.ts'
import { lootData, lootRow } from '../src/lootData.ts'
import { bossLoot, displayLoot, lootCount, lootTerms, zoneLoot, zoneLootCount, zoneLootTerms } from '../src/loot.ts'
import { item, itemName } from '../src/loadout.ts'
import { loadClientNames, nameRevision, readItemCache } from '../src/lootCache.ts'
import { fixture } from './itemCache.mjs'
import { catalog, zoneArtKey } from '../src/catalog.ts'

test('掉落详情覆盖整张表，三种语言均可离线查看，且只渲染当前语言', () => {
  assert.deepEqual(validateDetails(), {
    gear: 1701, weapons: 411, shields: 44, sets: 28, setItems: 157, effects: 334,
  })
  assert.equal(Object.values(lootFacts.items).filter((v) => v.random).length, 40)
  assert.equal(Object.values(lootFacts.sets).flatMap((v) => v.bonuses).length, 109)
  for (const [id] of lootData.items) {
    for (const lang of ['zh-CN', 'zh-TW', 'en']) {
      const lines = lootDetails({ id }, lang)
      assert.ok(lines.length > 0, lang + ' ' + id)
      for (const { text, right = '' } of lines) {
        assert.ok(text?.trim())
        assert.doesNotMatch(text + right, /[\u0000-\u001f<>]|undefined|NaN|\$\d|%\w/)
        assert.doesNotMatch(text + right, lang === 'en' ? /[\u3400-\u9fff]/ : /[A-Za-z]/)
      }
      const shown = lines.map((line) => line.text).join('\n')
      for (const [stat, value] of Object.entries(lootFacts.items[id].stats ?? {}))
        assert.ok(shown.includes(String(Math.abs(value))), 'Stat ' + stat + ' of ' + id)
    }
  }
  assert.deepEqual(lootDetails({ id: -1 }), [])
  // Weapons and everything that is cloth, leather, mail, plate or a shield wear out. Cloaks do not.
  const wears = ([, , , , , , slot, , , kind, sub]) => slot && (kind === 2 || (kind === 4 && slot !== 16 && sub > 0 && sub < 7))
  assert.deepEqual(lootData.items.filter((row) => wears(row) && !lootFacts.items[row[0]].durability).map(([id]) => id), [])
})
test('缺物品名时写英文名，可按同版本效果名查询，提示中的效果名与物品名称分开', () => {
  const item = bossLoot(3488, 'zh-CN').find((row) => row.id === 278990)
  assert.equal(item.name, '翁布里诺斯的左牙')
  assert.match(item.terms, /翁布里诺斯的左牙/)
  assert.match(lootTerms(3488), /奧里諾斯的左獠牙/)
  assert.doesNotMatch(lootDetails(item, 'zh-CN')[0].text, /效果名/)
  assert.equal(lootDetails(bossLoot(3488, 'zh-TW').find((r) => r.id === 278990), 'zh-TW')[0].text, '效果名稱：奧里諾斯的左獠牙')
  assert.doesNotMatch(lootDetails({ id: 278990 }, 'en')[0].text, /Effect name/)
})
test('249523 用配方说明补全中文名和附魔效果，保留原名和未来客户端译名的优先权', () => {
  const row = lootRow(249523)
  const cn = displayLoot(row, 'zh-CN')
  assert.equal(cn.name, '公式：附魔双手武器 - 力量')
  assert.ok(cn.terms.includes(cn.name) && cn.terms.includes(row[2]) && cn.terms.includes('#249523'))
  assert.equal(cn.original, 'Formula: Enchant 2H Weapon - Strength')
  const text = (it, l) => lootDetails(it, l).map((line) => line.text).join(' ')
  assert.match(text(cn, 'zh-CN'), /Formula:.*配方效果翻译.*附魔 \(290\).*双手近战武器.*力量提高 25 点/)
  assert.match(text(displayLoot(row, 'en'), 'en'), /Enchanting \(290\).*two-handed melee weapon.*\+25 Strength/)
  assert.match(text(displayLoot(row, 'zh-TW'), 'zh-TW'), /雙手近戰武器.*力量提高 25 點/)
  const fresh = displayLoot(row.with(1, '客户端译名'), 'zh-CN')
  assert.equal(fresh.name, '客户端译名')
  assert.doesNotMatch(text(fresh, 'zh-CN'), /Formula|翻译/)
})
test('物品提示保留热修属性、武器速度、负值和触发条件，区分命中、爆击与评级', () => {
  const text = (id, lang = 'zh-CN') => lootDetails({ id }, lang).map((r) => r.text).join('\n')
  const item = lootFacts.items
  assert.deepEqual(item[278427].weapon, [187, 282, 3.5, 67])
  assert.deepEqual(item[7682].weapon, [22, 45, 1.7, 19.63])
  assert.deepEqual(item[13952].weapon, [16, 65, 2, 20.33])
  assert.deepEqual(item[17780].weapon, [21, 57, 1.5, 26.07])
  assert.deepEqual(item[278427].stats, { 4: 22, 7: 32, 45: 20, crit: 1 })
  assert.match(text(278427), /\+1% 爆击几率/)
  assert.match(text(278427, 'en'), /67\.00 damage per second/)
  assert.match(text(278427, 'zh-TW'), /致命一擊/)
  assert.match(text(278411), /\+1\.5% 命中/)
  assert.equal(item[278312].stats[5], 22)
  assert.equal(item[269027].stats[7], -11)
  assert.equal(item[278926].stats[48], 23)
  assert.equal(item[7711].armor, 52)
  assert.equal(item[7712].armor, 39)
  assert.deepEqual(item[274294].stats, { 5: 9, 41: 13, 42: 5 })
  assert.match(text(278975), /200%.*12秒/)
  assert.match(text(278970), /44.*15.*5秒/)
  assert.match(text(278219), /90.*134/)
  assert.match(text(278433), /38.*12/)
  assert.match(text(278990, 'en'), /Tusk of Umbrinoth \(1\)[\s\S]*368.*416/)
  assert.match(text(278990, 'zh-TW'), /奧里諾斯的獠牙/)
  assert.match(text(276456), /38 点格挡/)
  assert.match(text(9387), /随机/)
  assert.match(text(279034), /猎人、法师、德鲁伊/)
  assert.match(text(872), /30 次/)
  assert.match(text(9483), /冷却时间 10 毫秒/)
  assert.match(text(11684, 'en'), /Cooldown 100 ms/)
  assert.match(text(274615), /冷却时间 6 分钟/)
  assert.match(text(273049, 'zh-TW'), /冷卻時間 6 小時/)
  assert.match(text(228166, 'en'), /Cooldown 2 days/)
  assert.match(text(273046), /33%.*1080/)
  assert.match(text(280068), /拳套技能提高1点/)
  assert.match(text(9399), /每秒伤害提高 11\.5 点/)
  assert.match(text(11630, 'en'), /Adds 18 damage per second/)
  assert.match(text(12654, 'zh-TW'), /每秒傷害提高 20 點/)
  assert.match(text(13377), /每秒伤害提高 20\.5 点/)
  assert.equal(bossLoot(268, 'zh-CN').find((row) => row.id === 12654).slot, '箭')
  assert.equal(bossLoot(475, 'en').find((row) => row.id === 13377).slot, 'Bullet')
  assert.match(lootFacts.sets[163].bonuses.at(-1)[1], /480/)
})
test('详情校验拒绝混入旧构建、无效套装、缺漏效果、数值错误与外部标记', () => {
  for (const corrupt of [
    (d) => { d.build = '1.60.1.71427' },
    (d) => { d.items[278427].weapon[3] = 67.13 },
    (d) => { delete d.items[7682].weaponModifier },
    (d) => { delete d.items[13377].ammoDps },
    (d) => { d.items[278427].set = '0' },
    (d) => { delete d.descriptions[1309320] },
    (d) => { d.descriptions[1309320][0] = '<span>物品</span>' },
    (d) => { d.sets[161].name[2] = d.sets[161].name[1] },
  ]) {
    const bad = structuredClone(lootFacts)
    corrupt(bad)
    assert.throws(() => validateDetails(bad))
  }
})

test('图鉴、客户端版本、来源表和打包的 Lua 数据完全一致', () => {
  assert.deepEqual(validateLoot(), {
    items: 2038, icons: 843, links: 3745, encounters: 267, groups: 29, grouped: 397, recipes: 341,
  })
  assert.equal(readFileSync('addon/ForeverLens_Journal/Loot.lua', 'utf8'), dataMark + lootLua())
  assert.deepEqual(catalog.filter((b) => !lootCount(b.encounter)).map((b) => b.encounter), [])
  assert.equal(catalog.filter((b) => b.raid && lootCount(b.encounter)).length, 23)
  assert.equal(lootCount(3312), 0)
  assert.deepEqual(bossLoot(3312, 'zh-TW'), [])
  assert.equal(lootTerms(3312), '')
  assert.deepEqual(bossLoot(-1, 'en'), [])
  assert.equal(lootTerms(-1), '')
  const names = lootData.items
  assert.deepEqual([1, 2, 3].map((i) => names.filter((r) => r[i]).length), [2037, 2038, 1994])
  assert.deepEqual(names.filter((r) => !r[1]).map(([i]) => i), [249523])
  for (const [id, cn, en, , rarity, , slot, , key, kind] of names) {
    assert.ok(![11743, 11768, 13148, 13175, 13950, 14543].includes(id))
    if (!slot || (kind !== 4 && kind !== 2)) continue
    const piece = item(id)
    assert.equal(piece?.quality, rarity)
    assert.equal(piece?.icon, key)
    assert.equal(piece?.type, slot)
    assert.equal(itemName(id, true), en)
    assert.equal(itemName(id, false), cn ?? '#' + id)
  }
})
test('单向校验也能捕获翻译、图标和首领对应关系的意外损坏', () => {
  const broken = structuredClone(lootData)
  broken.items[0][1] = null
  assert.throws(() => validateLoot(broken))
  broken.items[0][1] = lootData.items[0][1]
  broken.items[0][8] = 'missing_item_texture'
  assert.throws(() => validateLoot(broken), /Missing item image/)
  broken.items[0][8] = lootData.items[0][8]
  broken.bosses[3349].push(278427)
  assert.throws(() => validateLoot(broken), /Duplicate loot/)
  for (const [corrupt, reason] of [
    [(rows) => { rows[0].npc = undefined }, /Source of 209/],
    [(rows) => { rows[0].name[0] = null }, /209 10082/],
    [(rows) => { rows.reverse() }, /Unsorted kinds in 209/],
    [(rows) => { rows.at(-1).items.push(12470) }, /Duplicate loot in 209/],
    [(rows) => { rows[0].items.pop() }, /Expected values/],
    [(rows) => { rows.at(-1).items.pop() }, /No loot for 209 trash/],
    [(rows) => { rows.at(-1).recipes = rows[0].recipes }, /Shared recipes of 209 trash/],
    [(rows) => { rows[0].recipes = [12470] }, /Shared recipes of 209 10082/],
  ]) {
    const bad = structuredClone(lootData)
    corrupt(bad.zones[209])
    assert.throws(() => validateLoot(bad), reason)
  }
  for (const [corrupt, reason] of [
    [(refs) => { refs.bosses[3583][251403] = 'A' }, /Unseen recipe 251403 for 3583/],
    [(refs) => { refs.zones[209].at(-1)[1][9243] = 'A' }, /Unseen drop 9243 for 209 trash/],
  ]) {
    const refs = structuredClone(sources)
    corrupt(refs)
    assert.throws(() => validateLoot(lootData, refs), reason)
  }
})
test('小怪、稀有与宝箱按副本成组，没有可靠译名的来源只留种类', () => {
  const rows = (zone, locale) => zoneLoot(zone, locale).map(({ kind, name, items }) => [kind, name, items.length])
  assert.deepEqual(rows('祖尔法拉克', 'zh-CN'), [
    ['rare', '泽雷利斯', 2], ['rare', '灰尘怨灵', 2], ['rare', '杉达尔·沙掠者', 13],
    ['elite', '布莱中士', 3], ['trash', undefined, 1],
  ])
  assert.deepEqual(rows('克罗多克要塞', 'en'), [['rare', 'Kroog', 2], ['elite', 'Bossman Toof', 3], ['trash', undefined, 10]])
  assert.deepEqual(rows('克罗多克要塞', 'zh-CN'), [['rare', '克鲁格', 2], ['elite', undefined, 3], ['trash', undefined, 10]])
  // Five rares without a Traditional Chinese name make one list.
  assert.equal(zoneLoot('黑喉要塞', 'zh-CN').length, 6)
  assert.deepEqual(rows('黑喉要塞', 'zh-TW'), [['rare', undefined, 10], ['trash', undefined, 11]])
  assert.deepEqual(rows('深穴', 'en'), [['trash', undefined, 32], ['unconfirmed', undefined, 2]])
  assert.deepEqual(rows('怒焰裂谷', 'en'), [])
  // The last one is a normal creature with a drop of its own.
  assert.deepEqual(rows('影牙城堡', 'zh-CN'), [['rare', '死亡之誓', 2], ['elite', '地狱战马', 2],
    ['elite', '暗影军马', 0], ['trash', '阿鲁高的虚空行者', 1]])
  assert.deepEqual(rows('影牙城堡', 'zh-TW'), [['rare', '死亡誓言者隊長', 2], ['elite', undefined, 2],
    ['elite', '暗影戰馬', 0], ['trash', undefined, 1]])
  assert.equal(zoneLootCount('黑石塔下层'), 36)
  // The recipes of the bosses count once, however many creatures have them. Some have nothing else.
  assert.equal(zoneLootCount('祖尔法拉克'), 41)
  assert.deepEqual(zoneLoot('祖尔法拉克', 'zh-CN').map(({ recipes }) => recipes.length), [20, 20, 20, 20, 0])
  assert.deepEqual(zoneLoot('祖尔法拉克', 'en')[3].recipes.map(({ id }) => id),
    bossLoot(1887, 'en').filter((v) => v.source === 'recipe').map(({ id }) => id))
  const [hukku] = zoneLoot('沉没的神庙', 'zh-TW').filter(({ name }) => name === '胡庫')
  assert.deepEqual([hukku.items.length, hukku.recipes.length], [0, 20])
  const terms = zoneLootTerms('祖尔法拉克')
  for (const word of ['沙漠玫瑰', 'The Desert Rose', '#274648', '布莱中士', 'Sergeant Bly', '布萊中士'])
    assert.ok(terms.includes(word), word)
  // What a boss drops as well stays in both places. World drops, consumables and quest items stay out.
  assert.ok(lootData.bosses[272].includes(16696) && lootData.zones[229].at(-1).items.includes(16696))
  for (const rows of Object.values(lootData.zones)) for (const id of rows.flatMap((row) => row.items)) {
    const [, , , , quality, , , , , kind] = lootRow(id)
    assert.ok(quality >= 2 && [1, 2, 4, 9].includes(kind), String(id))
    assert.ok(quality > 2 || !lootFacts.items[id].random, 'Random green item ' + id)
  }
  const lua = lootLua()
  assert.ok(lua.includes('F.zoneLoot = {'))
  assert.ok(lua.includes('from("elite",{286429,286428,286430},264773,nil,"Bossman Toof",nil)'))
  for (const zone of Object.keys(lootData.zones)) {
    assert.ok(catalog.some((b) => zoneArtKey(b.zone) === zone))
    assert.ok(lua.includes('    ["' + zone + '"]={'))
  }
})
test('自查会列出没有出处的团本史诗装备，制造、任务奖励和 PvP 装备除外', () => {
  assert.deepEqual(epicsWithoutSource(), [])
  const items = lootData.items.filter(([id]) => ![278452, 278989, 279511].includes(id))
  assert.deepEqual(epicsWithoutSource({ items }).map(([id]) => id), [278452, 278989, 279511])
  // It knows no recipes. The trash of the raids has these.
  const recipes = (zone) => lootData.zones[zone].flatMap((row) => row.items).filter((id) => lootRow(id)[9] === 9)
  assert.deepEqual(recipes(3052), Array.from({ length: 28 }, (_, i) => 279295 + i))
  assert.equal(recipes(2981).filter((id) => recipes(3052).includes(id)).length, 15)
})
test('商人出售的图纸和腰带不会再混进首领掉落', () => {
  // First and last ID of each range that vendors sell, and a neighbour that does drop.
  for (const id of [251360, 251364, 251375, 251384, 252777, 252782, 252798, 252803, 252820, 252825, 272403]) {
    assert.equal(lootRow(id), undefined)
    const data = structuredClone(lootData)
    data.items.push([id, ...data.items[0].slice(1)])
    data.items.sort((a, b) => a[0] - b[0])
    assert.throws(() => validateLoot(data), new RegExp('Sold by a vendor ' + id))
  }
  for (const id of [251354, 252776, 252797, 252819]) assert.ok(lootRow(id))
})
test('世界掉落和从未在首领身上见过的物品不归给首领', () => {
  for (const id of [1447, 10110, 12728, 287070]) {
    assert.equal(lootRow(id), undefined)
    const data = structuredClone(lootData)
    data.items.push([id, ...data.items[0].slice(1)])
    data.items.sort((a, b) => a[0] - b[0])
    assert.throws(() => validateLoot(data), new RegExp('World drop ' + id))
  }
  assert.equal(lootRow(13164), undefined)
  const bosses = (id) => catalog.filter((b) => lootData.bosses[b.encounter].includes(id)).map((b) => b.encounter)
  assert.deepEqual([271718, 11841, 10330].map(bosses), [[3479], [234], [450]])
})
test('掉落来源区分任务升级、首领宝箱、随从、贡品、套装凭证、共享物品和配方', () => {
  const ids = (n) => bossLoot(n, 'zh-CN').map((v) => v.id)
  const source = (n, id) => bossLoot(n, 'zh-CN').find((v) => v.id === id)?.source
  assert.ok(ids(3487).includes(278943) && !ids(3490).includes(278943))
  for (const id of [278957, 269027]) assert.equal(source(3490, id), 'chest')
  assert.equal(source(3490, 279039), 'token')
  assert.equal(source(3343, 16665), 'hunterBook')
  assert.ok(ids(3347).includes(278411) && !ids(3343).includes(278411))
  // These trousers have the item level of Nythus' armour, not the one of the Council's.
  assert.ok(ids(3348).includes(278408) && !ids(3347).includes(278408))
  assert.ok(ids(3348).includes(266151))
  for (const id of [276786, 266152, 266153, 280879, 252512]) assert.equal(lootRow(id), undefined)
  assert.equal(source(1084, 18422), 'horde')
  assert.equal(source(1084, 18423), 'alliance')
  assert.equal(source(1084, 18705), 'hunter')
  assert.equal(source(3491, 277172), 'shard')
  assert.equal(source(484, 13335), 'mount')
  assert.equal(source(3349, 280603), 'mount')
  assert.match(lootTerms(3349), /灰色德鲁伊驼鹿坐骑/)
  assert.ok(ids(585).includes(6446) && source(241, 18653) === 'recipe')
  assert.equal(source(3644, 270180), 'alliance')
  for (const id of [227, 548, 3583])
    assert.equal(bossLoot(id, 'en').filter((v) => v.source === 'recipe').length, 20)
  for (const id of [278989, 278685, 278915, 278948]) assert.ok(ids(3488).includes(id))
  assert.ok(ids(3490).includes(278987) && ids(3348).includes(278452) && ids(244).includes(11746))
  for (const id of [16673, 16696, 16713, 16680, 16716]) assert.ok(ids(272).includes(id))
  assert.equal(source(233, 11755), 'companion')
  for (const [id, items] of Object.entries({
    3063: [12952, 12953, 12960, 13522, 16669, 22225], 600: [9479, 274654, 274655],
    450: [7723, 7724, 7726, 10330], 2742: [1937, 2169, 285292],
  })) assert.deepEqual(ids(+id).filter((item) => source(+id, item) === 'companion').sort((a, b) => a - b), items)
  assert.equal(bossLoot(3063, 'en').find((v) => v.id === 13522).group, 'recipe')
  assert.equal(bossLoot(3589, 'zh-CN').find((v) => v.id === 10804).slot, '单手锤')
  assert.deepEqual(ids(3589).slice(0, 7).map((id) => source(3589, id)),
    [undefined, undefined, undefined, 'companion', 'companion', 'companion', 'recipe'])
  assert.equal(bossLoot(368, 'en').filter((v) => v.source === 'tribute').length, 21)
  // Class books drop from many kinds of creatures.
  assert.ok(!ids(1084).includes(17413))
  assert.ok(bossLoot(3341, 'en').find((v) => v.id === 266436)?.shared)
  assert.equal(bossLoot(3349, 'en').find((v) => v.id === 278427)?.shared, false)
})
test('中文、英文和繁中以物品编号关联热修名称和图标', () => {
  assert.deepEqual(lootRow(278202).slice(7, 9), [7957673, 'inv_polearm_2h_raidhyjalc60_d_01'])
  for (const [locale, name] of [
    ['zh-CN', '世界之脊巨锤'], ['en', 'Worldspine Maul'], ['zh-TW', '世脊重錘'],
  ]) {
    const row = bossLoot(3349, locale).find((i) => i.id === 278427)
    assert.equal(row.name, name)
    assert.equal(row.level, 70)
    assert.ok(lootTerms(3349).includes(name))
    assert.ok(row.terms.includes('#278427'))
    assert.ok(!('best' in row) && !('bis' in row) && !('chance' in row))
  }
  const missing = bossLoot(3488, 'zh-TW').find((i) => i.id === 278990)
  assert.equal(missing.name, '奧里諾斯的左獠牙（暫譯）')
  assert.equal(missing.original, 'Left Tusk of Umbrinoth')
  assert.equal(missing.level, 72)
})

test('本机物品名只能补同版本、同语言、同物品的空缺，错误文件不会覆盖图鉴', async () => {
  const tw = 'zh-TW'
  const data = fixture(3, [[278990, '測試物品', 1], [278488, '|cfff假的', 0]])
  assert.throws(() => readItemCache(data, 'zh-CN'), /locale/)
  assert.throws(() => readItemCache(data.slice(0, -8), tw), /length/)
  assert.throws(() => readItemCache(fixture(3, [], 71427), tw), /build/)
  const conflict = fixture(3, [[278990, '甲', 0], [278990, '乙', 1]])
  assert.equal(readItemCache(conflict, tw).additions.size, 0)
  const result = readItemCache(data, tw)
  assert.equal(result.agreeing, 8)
  assert.deepEqual([...result.additions], [[278990, '測試物品']])
  assert.equal(nameRevision(), 0)
  await assert.rejects(loadClientNames(new File([data], 'unrelated.bin'), tw))
  assert.equal(await loadClientNames(new File([data], 'DBCache.bin'), tw), 1)
  assert.equal(nameRevision(), 1)
  assert.ok(lootTerms(3488).includes('測試物品'))
  assert.equal(bossLoot(3488, tw).find((r) => r.id === 278990).name, '測試物品')
  assert.equal(bossLoot(3488, 'zh-CN').find((r) => r.id === 278990).name, '翁布里诺斯的左牙')
})
