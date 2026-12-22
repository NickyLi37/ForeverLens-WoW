import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { lootLua, validateDetails, validateLoot } from '../scripts/loot.mjs'
import { lootDetails, lootFacts } from '../src/lootDetails.ts'
import { lootData, lootRow } from '../src/lootData.ts'
import { bossLoot, lootCount, lootTerms } from '../src/loot.ts'
import { item, itemName } from '../src/loadout.ts'
import { loadClientNames, nameRevision, readItemCache } from '../src/lootCache.ts'
import { fixture } from './itemCache.mjs'
import { catalog } from '../src/catalog.ts'

test('掉落详情覆盖整张表，三种语言均可离线查看，且只渲染当前语言', () => {
  assert.deepEqual(validateDetails(), {
    gear: 1430, weapons: 331, shields: 42, sets: 28, setItems: 120, effects: 293,
  })
  assert.equal(Object.values(lootFacts.items).filter((v) => v.random).length, 49)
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
    }
  }
  assert.deepEqual(lootDetails({ id: -1 }), [])
})
test('缺物品名时可按同版本效果名查询，提示中的效果名与物品名称分开', () => {
  const item = bossLoot(3488, 'zh-CN').find((row) => row.id === 278990)
  assert.equal(item.name, '名称待核实')
  assert.match(item.terms, /翁布里诺斯的左牙/)
  assert.match(lootTerms(3488), /奧里諾斯的左獠牙/)
  assert.equal(lootDetails(item, 'zh-CN')[0].text, '效果名：翁布里诺斯的左牙')
  assert.equal(lootDetails(item, 'zh-TW')[0].text, '效果名稱：奧里諾斯的左獠牙')
  assert.doesNotMatch(lootDetails({ id: 278990 }, 'en')[0].text, /Effect name/)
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
  assert.deepEqual(validateLoot(), { items: 1682, icons: 786, links: 3720, encounters: 267 })
  assert.equal(readFileSync('addon/ForeverLens/Loot.lua', 'utf8'), lootLua())
  assert.deepEqual(catalog.filter((b) => !lootCount(b.encounter)).map((b) => b.encounter), [])
  assert.equal(catalog.filter((b) => b.raid && lootCount(b.encounter)).length, 23)
  assert.equal(lootCount(3312), 0)
  assert.deepEqual(bossLoot(3312, 'zh-TW'), [])
  assert.equal(lootTerms(3312), '')
  assert.deepEqual(bossLoot(-1, 'en'), [])
  assert.equal(lootTerms(-1), '')
  const names = lootData.items
  assert.deepEqual([1, 2, 3].map((i) => names.filter((r) => r[i]).length), [1681, 1682, 1658])
  assert.deepEqual(names.filter((r) => !r[1]).map(([i]) => i), [278990])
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
})
test('商人出售的图纸不会再混进首领掉落', () => {
  // First and last ID of each range sold for Merchant's Favor, and a neighbour that does drop.
  for (const id of [251360, 251364, 251375, 251384, 252777, 252782, 252798, 252803, 252820, 252825]) {
    assert.equal(lootRow(id), undefined)
    const data = structuredClone(lootData)
    data.items.push([id, ...data.items[0].slice(1)])
    data.items.sort((a, b) => a[0] - b[0])
    assert.throws(() => validateLoot(data), new RegExp('Sold by a vendor ' + id))
  }
  for (const id of [251354, 252776, 252797, 252819]) assert.ok(lootRow(id))
})
test('掉落来源区分任务升级、首领宝箱、套装凭证、共享物品和配方', () => {
  const ids = (n) => bossLoot(n, 'zh-CN').map((v) => v.id)
  const source = (n, id) => bossLoot(n, 'zh-CN').find((v) => v.id === id)?.source
  assert.ok(ids(3487).includes(278943) && !ids(3490).includes(278943))
  for (const id of [278957, 269027]) assert.equal(source(3490, id), 'chest')
  assert.equal(source(3490, 279039), 'token')
  assert.equal(source(3343, 16665), 'hunterBook')
  assert.ok(ids(3347).includes(278411) && !ids(3343).includes(278411))
  assert.ok(ids(3344).includes(272403))
  assert.ok(ids(3348).includes(266151))
  for (const id of [276786, 266152, 266153, 280879, 252512]) assert.equal(lootRow(id), undefined)
  assert.equal(source(1084, 18422), 'horde')
  assert.equal(source(1084, 18423), 'alliance')
  assert.equal(source(1084, 18705), 'hunter')
  assert.equal(source(3491, 277172), 'shard')
  assert.equal(source(484, 13335), 'mount')
  assert.equal(source(3644, 270180), 'alliance')
  assert.ok(ids(3644).includes(286985))
  assert.equal(bossLoot(227, 'en').filter((v) => v.group === 'recipe').length, 20)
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
  assert.equal(missing.name, '名稱待核實')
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
  assert.equal(bossLoot(3488, 'zh-CN').find((r) => r.id === 278990).name, '名称待核实')
})
