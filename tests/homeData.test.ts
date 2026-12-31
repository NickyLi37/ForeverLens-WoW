import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog } from '../src/catalog.ts'
import { resetKey } from '../src/counted.ts'
import { homeData, homeSearch, matchesHome } from '../src/homeData.ts'
import type { Fight } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

function fight(
  i: number,
  encounter: number,
  result: Fight['result'],
  extra: Partial<Fight> = {},
): Fight {
  return {
    id: 'sample-' + i,
    file: 'sample',
    started: new Date(Date.UTC(2026, 0, 1, 23, 59, 58 + i)).toISOString().slice(0, -1),
    name: '模拟首领',
    zone: '模拟区域',
    encounter,
    result,
    // Long enough to count, although nothing is in it.
    duration: 60,
    difficulty: 1,
    size: 5,
    actors: [],
    events: [],
    advanced: false,
    ...extra,
  }
}

test('首领条逐格使用图鉴顺序并独立选场，失败和缺尾不会冒充击杀', () => {
  const first = fight(1, 3487, 'kill')
  const wipe = fight(2, 3487, 'wipe')
  const incomplete = fight(3, 3490, 'partial')
  const home = homeData([wipe, first, incomplete])
  const list = home.raids.flatMap((z) => z.slots || [])
  assert.equal(list.length, 23)
  assert.deepEqual(
    list.map((s) => s.boss.encounter),
    catalog.filter((b) => b.raid).map((b) => b.encounter),
  )
  const chosen = list.find((s) => s.boss.encounter === 3487)
  assert.equal(chosen?.pulls, 2)
  assert.equal(chosen?.chosen, first)
  assert.equal(list.find((s) => s.boss.encounter === 3490)?.chosen, incomplete)
  assert.equal(list.filter((s) => !s.chosen).length, 21)
  assert.ok(home.dungeons.every((z) => !z.slots))
})

test('空记录的主页保留三团本和全部地下城，入口没有生成战斗', () => {
  const home = homeData([])
  assert.deepEqual(
    home.raids.map((z) => [z.zone, z.size, z.total]),
    [
      ['深穴', 10, 9],
      ['海加尔峰', 20, 13],
      ['奥妮克希亚的巢穴', 40, 1],
    ],
  )
  assert.equal(home.dungeons.length, 29)
  assert.equal(home.dungeons[0].zoneEn, 'Stratholme')
  assert.equal(home.dungeons[0].level, '58–60')
  assert.deepEqual(home.recent, [])
  const cards = [...home.raids, ...home.dungeons]
  assert.equal(
    cards.reduce((sum, z) => sum + z.total, 0),
    267,
  )
  assert.ok(cards.every((z) => !z.chosen && !z.latest && z.wins === 0 && z.tried === 0))
})

test('首领击杀优先直达，最近活动保留后续失败；进度和尝试次数分别统计', () => {
  const first = fight(1, 3341, 'kill')
  const alias = fight(2, 0, 'kill', { mapId: 2981, name: 'Anara Chillwind' })
  const lost = fight(3, 3346, 'wipe')
  const pack = fight(4, 3349, 'pack', { mapId: 2981 })
  const data = Object.freeze([first, lost, pack, alias])
  const home = homeData(data)
  assert.equal(data[0], first)
  const z = home.raids[1]
  assert.equal(z.chosen, alias)
  assert.equal(z.latest, lost)
  assert.deepEqual([z.pulls, z.kills, z.packs, z.tried, z.wins], [3, 2, 1, 2, 1])
  assert.deepEqual(home.recent, [lost, alias, first])
  assert.deepEqual([home.pulls, home.kills, home.packs], [3, 2, 1])
})

test('疑似重置留在最近战斗里，不算进次数、进度和搜索，恢复计入后才算', () => {
  const lost = fight(1, 3341, 'wipe')
  const reset = fight(2, 3341, 'wipe', { duration: 1.2 })
  const alone = fight(3, 3490, 'wipe', { duration: 0.8 })
  const home = homeData([alone, reset, lost])
  assert.deepEqual(home.recent, [alone, reset, lost])
  assert.deepEqual([home.pulls, home.raids[1].pulls, home.raids[1].chosen, home.raids[1].latest], [1, 1, lost, lost])
  // A boss that was only ever reset has not been tried yet.
  assert.deepEqual([home.raids[0].pulls, home.raids[0].tried, home.raids[0].chosen], [0, 0, undefined])
  assert.equal(homeSearch(home, '#3341')[0].chosen, lost)
  assert.equal(homeSearch(home, '#3490')[0].chosen, undefined)
  const counted = homeData([alone, reset, lost], new Map([[resetKey(reset), true]]))
  assert.deepEqual([counted.pulls, counted.raids[1].pulls, counted.raids[1].latest], [2, 2, reset])
})

test('同一场延迟结算只计一次，时间相同但不同编号的尝试不能合并', () => {
  const open = fight(1, 3491, 'partial')
  const kill = { ...open, result: 'kill' as const }
  const other = { ...open, id: 'another', result: 'wipe' as const }
  for (const records of [
    [open, kill, other],
    [kill, open, other],
  ]) {
    const z = homeData(records).raids[0]
    assert.equal(z.chosen, kill)
    assert.deepEqual([z.pulls, z.kills, z.tried, z.wins], [2, 1, 1, 1])
  }
})

test('地下城按最近首领尝试、仅小怪、无记录排序，小怪不覆盖失败和未完整记录', () => {
  const lost = fight(1, 473, 'wipe')
  const partial = fight(2, 2805, 'partial', { duration: 0.4 })
  const pack = fight(3, 0, 'pack', { mapId: 289 })
  const english = fight(4, 0, 'pack', { zone: 'Stormwind Stockade' })
  const { dungeons } = homeData([pack, lost, partial, english])
  assert.deepEqual(
    dungeons.slice(0, 4).map((z) => z.zone),
    ['通灵学院', '斯坦索姆', '暴风城监狱', '黑石塔下层'],
  )
  assert.equal(dungeons[0].chosen, partial)
  assert.equal(dungeons[1].chosen, lost)
  assert.equal(dungeons[2].chosen, english)
  assert.equal(dungeons[2].tried, 0)
  assert.deepEqual(homeData([pack, english]).recent, [english, pack])
})

test('黑石塔两层分开统计，共用地图编号的无楼层小怪不能归到任一侧', () => {
  const upper = fight(1, 3063, 'kill', { mapId: 229 })
  const lower = fight(2, 275, 'wipe', { mapId: 229 })
  const trash = fight(3, 0, 'pack', { mapId: 229, zone: '黑石塔' })
  const known = fight(4, 0, 'pack', { mapId: 229, subzone: 'Upper Blackrock Spire' })
  const home = homeData([upper, lower, trash, known])
  assert.deepEqual(
    home.dungeons.filter((z) => z.map === 229).map((z) => [z.zone, z.chosen, z.packs]),
    [
      ['黑石塔下层', lower, 0],
      ['黑石塔上层', upper, 1],
    ],
  )
  assert.equal(home.packs, 2)
})

test('未知区域的战斗可在最近记录中打开，未识别首领不占用图鉴进度', () => {
  const records = parseLog(raidLog(20), 'sample.txt').fights
  const home = homeData(records)
  assert.deepEqual([home.pulls, home.kills], [2, 1])
  assert.equal(home.recent[0], records[1])
  assert.ok([...home.raids, ...home.dungeons].every((z) => !z.chosen))
  const other = { ...records[1], mapId: 2981 }
  const z = homeData([other]).raids[1]
  assert.deepEqual([z.pulls, z.kills, z.tried, z.wins], [1, 1, 0, 0])
  assert.equal(z.chosen, other)
})

test('图鉴中的每个遭遇均能正确归区，老编号和当前编号共用同一进度', () => {
  const all = catalog.map((entry, i) => fight(i, entry.encounter, 'kill', { mapId: entry.mapId }))
  const older = fight(all.length, 2761, 'kill', { mapId: 48 })
  const home = homeData([...all, older])
  assert.equal(home.kills, catalog.length + 1)
  const zones = [...home.raids, ...home.dungeons]
  assert.ok(zones.every((z) => z.total === z.tried && z.total === z.wins))
  assert.equal(home.dungeons[0].chosen, older)
  assert.equal(home.dungeons[0].kills, home.dungeons[0].wins + 1)
})

test('搜索支持中英文、常用简称、首领别名、老编号、全角标点和组合条件', () => {
  const { raids, dungeons } = homeData([])
  const zones = [...raids, ...dungeons]
  const search = (query: string) => zones.filter((z) => matchesHome(z, query)).map((z) => z.zone)
  assert.equal(search('  ').length, 32)
  assert.deepEqual(search('海山 Kathris'), ['海加尔峰'])
  assert.deepEqual(search('卡斯里斯  ＃３３４６'), ['海加尔峰'])
  assert.deepEqual(search('Del’lynar Songwood'), ['深穴'])
  assert.deepEqual(search('oNy'), ['奥妮克希亚的巢穴'])
  assert.deepEqual(search('黑上'), ['黑石塔上层'])
  assert.deepEqual(search('黑下 LBRS'), ['黑石塔下层'])
  assert.deepEqual(search('UBRS 盖斯'), ['黑石塔上层'])
  assert.deepEqual(search('监狱'), ['奥卡兹监狱', '暴风城监狱'])
  assert.deepEqual(search('#2761'), ['黑暗深渊'])
  assert.deepEqual(search('STSM  海加尔山'), [])
  for (const hidden of ['#3312', '法力怨魂', '法力怨靈', 'Mana Wraith']) assert.deepEqual(search(hidden), [])
})

test('每个副本和首领均能通过双语全名、别名与编号命中，包括带数字的名称', () => {
  const home = homeData([])
  const zones = [...home.raids, ...home.dungeons]
  for (const z of zones) {
    for (const label of [z.zone, z.zoneEn]) {
      const hits = homeSearch(home, label)
      assert.equal(hits.length, 1, label)
      assert.equal(hits[0].zone, z)
      assert.equal(hits[0].boss, undefined)
    }
  }
  for (const b of catalog) {
    const zone = zones.find((z) => z.zone === b.zone)!
    assert.equal(homeSearch(home, b.zone + ' ' + b.name)[0]?.boss, b)
    assert.equal(homeSearch(home, b.zoneEn + ' ' + b.nameEn)[0]?.boss, b)
    for (const label of [b.name, b.nameEn, '#' + b.encounter, ...(b.aliases || [])]) {
      assert.ok(matchesHome(zone, label), label)
      const [hit] = homeSearch(home, label)
      assert.equal(hit?.boss, b, label)
      assert.equal(hit.zone, zone)
      assert.equal(hit.chosen, undefined)
    }
  }
})

test('副本简称不展开全本首领，搜索具体首领只打开该首领的最新击杀或最近尝试', () => {
  const early = fight(1, 3341, 'kill')
  const won = fight(2, 0, 'kill', { name: 'Anara Chillwind', mapId: 2981 })
  const lost = fight(3, 3341, 'wipe')
  const firstWipe = fight(4, 3346, 'wipe')
  const lastWipe = fight(5, 3346, 'wipe')
  const other = fight(6, 3347, 'kill')
  const home = homeData([firstWipe, early, lost, lastWipe, won, other])
  const search = (s: string) => homeSearch(home, s)
  assert.deepEqual(search('海山'), [{ zone: home.raids[1], chosen: other }])
  for (const query of ['月蚀', '海山 月蚀', 'Hyjal Anara', '海山　＃ ３３４１', '2981 月蚀']) {
    const hits = search(query)
    assert.equal(hits.length, 1, query)
    assert.equal(hits[0].boss?.encounter, 3341)
    assert.equal(hits[0].chosen, won)
  }
  assert.equal(search('海加尔山 卡斯里斯')[0].chosen, lastWipe)
  assert.equal(search('荒野之王')[0].chosen, undefined)
  for (const s of [' ', '月蚀 卡斯里斯', '月蚀 #3346', '深穴 #3341', '#999999']) {
    assert.deepEqual(search(s), [], s)
  }
})

test('首领精确匹配优先于同名副本，只有小怪的副本不能替代首领战', () => {
  const pack = fight(1, 1084, 'pack', { mapId: 249 })
  const home = homeData([pack])
  assert.deepEqual(homeSearch(home, '黑龙'), [{ zone: home.raids[2], chosen: pack }])
  for (const name of ['奥妮克希亚', 'Onyxia']) {
    const [hit] = homeSearch(home, name)
    assert.equal(hit.boss?.encounter, 1084)
    assert.equal(hit.chosen, undefined)
  }
})

test('黑石塔地图 229、遭遇 #229 和旧版遭遇编号分别定位到正确记录', () => {
  const lower = fight(1, 275, 'kill')
  const upper = fight(2, 3063, 'kill')
  const brd = fight(3, 229, 'kill')
  const legacy = fight(4, 2761, 'kill')
  const home = homeData([lower, upper, brd, legacy])
  for (const term of ['229', 'map:229', '地图：２２９']) {
    assert.deepEqual(
      homeSearch(home, term).map((h) => h.chosen),
      [upper, lower],
    )
  }
  assert.equal(homeSearch(home, '#229')[0].chosen, brd)
  assert.equal(homeSearch(home, '黑上')[0].chosen, upper)
  assert.equal(homeSearch(home, 'UBRS 盖斯')[0].chosen, upper)
  assert.equal(homeSearch(home, '黑下')[0].chosen, lower)
  assert.equal(homeSearch(home, '#2761')[0].chosen, legacy)
  assert.equal(homeSearch(home, '加摩拉')[0].chosen, legacy)
  assert.equal(homeSearch(home, '欧莫克大王')[0].chosen, undefined)
})

test('隐藏的遭遇保留战斗记录，不会解锁攻略或增加达拉然城的首领进度', () => {
  const raw = fight(2, 3312, 'kill', { name: '法力怨魂', mapId: 2959, zone: '达拉然城' })
  const shade = fight(1, 3303, 'kill', { name: '大法师之影', mapId: 2959 })
  const home = homeData([raw, shade])
  const z = home.dungeons.find((entry) => entry.zoneEn === 'City of Dalaran')!
  assert.deepEqual(home.recent, [raw, shade])
  assert.deepEqual([z.total, z.tried, z.wins], [8, 1, 1])
})
