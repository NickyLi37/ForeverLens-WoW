import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { beside, gearPerKill, report, table, target, text } from '../scripts/odds.mjs'
import { catalog } from '../src/catalog.ts'
import { lootData, lootRow } from '../src/lootData.ts'
import { bossLoot, isShared, rateNote, recipeRate } from '../src/loot.ts'
import { chance, odds, percent } from '../src/odds.ts'

const counts = JSON.parse(readFileSync(new URL('../scripts/odds-counts.json', import.meta.url), 'utf8')).bosses
const sum = (list) => list.reduce((a, b) => a + b, 0)
const equipment = (id) => { const row = lootRow(id); return row[6] > 0 && (row[9] === 2 || row[9] === 4) }

test('掉落几率表与计数、规则和掉落清单一致', () => {
  assert.equal(readFileSync(target, 'utf8'), text, 'Run node scripts/odds.mjs')
  for (const { encounter, nameEn } of catalog) {
    const boss = odds.bosses[encounter]
    assert.ok(boss, nameEn)
    for (const id of Object.keys(boss.items ?? {}))
      assert.ok(lootData.bosses[encounter].includes(+id), nameEn + ' ' + id)
    for (const value of [boss.gear, boss.recipe, ...Object.values(boss.items ?? {})])
      assert.ok(value === undefined || value === null || (value > 0 && value <= 100), nameEn + ' ' + value)
  }
})

test('每个首领的装备几率加起来就是每次掉的件数', () => {
  for (const { encounter, nameEn, raid } of catalog) {
    const boss = odds.bosses[encounter]
    const each = gearPerKill[encounter]
    if (!each) continue
    const grouped = raid ? [] : table(encounter).filter(({ ids }) => ids.some(equipment)).flatMap(({ ids }) => ids)
    // Dungeon epics come on top, about one in eighty kills, and so do two special pieces.
    const list = new Set([...grouped, ...lootData.bosses[encounter].filter((id) => equipment(id)
      && (raid || (lootRow(id)[4] < 4 && !beside[encounter]?.includes(id))))])
    const total = sum([...list].map((id) => chance(boss, id, equipment(id)) ?? 0)) / 100
    assert.ok(Math.abs(total - each) < 0.12 * each, `${nameEn}: ${total} for ${each}`)
  }
})

test('队伍掷骰的完整记录和每次件数对得上', () => {
  let rolled = 0
  let expected = 0
  for (const { encounter, raid } of catalog) {
    const [kills, , items] = raid ? [0] : counts[encounter] ?? [0]
    // Chests have no group roll of their own, and the dwarves are three separate corpses.
    if (!kills || [243, 548, 2791].includes(encounter)) continue
    for (const { pieces, ids } of table(encounter)) {
      rolled += sum(ids.map((id) => items[id]?.[0] ?? 0))
      expected += pieces * kills
    }
  }
  assert.ok(expected > 1500)
  assert.ok(Math.abs(rolled / expected - 1) < 0.02, `${rolled} of ${expected}`)
  assert.ok(report.visible > 0.8 && report.visible < 1)
  assert.ok(report.recipe > 0.13 && report.recipe < 0.2)
  assert.ok(report.epic > 0.005 && report.epic < 0.02)
})

test('掉落页只写百分比，查不到的留空', () => {
  assert.equal(percent(11.1), '11%')
  assert.equal(percent(0.6), '0.6%')
  assert.equal(percent(100), '100%')
  const chillhowl = bossLoot(3491, 'zh-CN')
  assert.deepEqual(new Set(chillhowl.filter((item) => item.level).map((item) => item.rate)), new Set(['11%', '2%']))
  assert.equal(chillhowl.find((item) => item.source === 'shard').rate, '100%')
  assert.equal(bossLoot(3337, 'en').find((item) => item.source === 'quest').rate, undefined)
  assert.ok(bossLoot(3349, 'en').every((item) => item.rate === undefined))
  assert.equal(recipeRate(1084), undefined)
  const grebmar = bossLoot(229, 'zh-CN')
  const recipes = grebmar.filter(isShared)
  assert.equal(recipes.length, 20)
  assert.deepEqual(new Set(recipes.map((item) => item.rate)), new Set(['0.9%']))
  assert.match(recipeRate(229), /^1\d%$/)
  // A boss's own plan keeps its own figure and stays out of the shared ones.
  const own = bossLoot(3062, 'en').find((item) => item.id === 249520)
  assert.equal(isShared(own), false)
  assert.match(own.rate, /^\d+%$/)
  for (const { encounter } of catalog)
    for (const item of bossLoot(encounter, 'en'))
      assert.ok(item.rate === undefined || /^(?:\d{1,3}|0\.\d)%$/.test(item.rate), item.name)
})

test('没有可靠记录的首领和物品留空，同场的两名首领各掷一次配方', () => {
  const rates = (boss) => bossLoot(boss, 'en').filter((item) => equipment(item.id) && lootRow(item.id)[4] < 4).map((item) => item.rate)
  // No kill of the first two is on record, and Theldren's three left nothing from his list.
  for (const [boss, pieces] of [[2794, 3], [3504, 2], [3758, 4]])
    assert.deepEqual(rates(boss), Array(pieces).fill(undefined))
  // The ring/bracers pool is independent of the disputed five-piece pool.
  assert.deepEqual(rates(429).sort(), ['50%', '50%', ...Array(5).fill(undefined)])
  for (const id of [243, 2791, 3479, 429, 2807]) {
    assert.equal(odds.bosses[id].uncertain, true)
    assert.ok(bossLoot(id, 'zh-CN').some((item) => item.rate === undefined))
  }
  for (const id of [274608, 274609, 274610])
    assert.equal(chance(odds.bosses[3479], id, true), undefined)
  assert.ok(chance(odds.bosses[3479], 271718, true))
  assert.ok(chance(odds.bosses[2812], 16716, true) > 0)
  assert.equal(chance(odds.bosses[2807], 16722, true), undefined)
  // One hat and two bows in 35 kills say too little against five equal pieces.
  assert.deepEqual(rates(343), Array(5).fill('20%'))
  // Nobody knows how often the start of the legendary quest drops. The others share both pieces.
  const nythus = bossLoot(3348, 'en').filter((item) => equipment(item.id))
  assert.deepEqual(nythus.filter((item) => !item.rate).map((item) => item.id), [266151])
  assert.ok(Math.abs(sum(nythus.map((item) => chance(odds.bosses[3348], item.id, true) ?? 0)) - 200) < 1)
  assert.deepEqual([447, 450, 600].map((boss) => recipeRate(boss)), ['17%', '32%', '32%'])
})

test('百分比上方只写一句，每个首领都一样，没有百分比就不写', () => {
  const seen = { '': 0, 每次击杀的估算掉率: 0 }
  for (const { encounter } of catalog) {
    const items = bossLoot(encounter, 'zh-CN')
    const note = rateNote(items, false)
    assert.equal(note, items.some((item) => item.rate) ? '每次击杀的估算掉率' : '', String(encounter))
    assert.equal(rateNote(items, true), note && 'Estimated per kill')
    seen[note]++
  }
  // Both kinds exist, and most bosses have figures.
  assert.ok(seen[''] > 0 && seen.每次击杀的估算掉率 > 200, JSON.stringify(seen))
  // These used to name rolls, a small sample, tokens, gaps in the records and a chest.
  for (const id of [2808, 241, 3343, 3479, 3490]) assert.equal(rateNote(bossLoot(id, 'zh-CN'), false), '每次击杀的估算掉率', String(id))
  // Not one figure of these two chests is known.
  for (const id of [243, 2791]) assert.equal(rateNote(bossLoot(id, 'zh-CN'), false), '', String(id))
})

test('通灵学院、共享配方和低样本场次不冒充必掉', () => {
  for (const id of [2794, 3504, 3758, 3760]) assert.ok(bossLoot(id).every((r) => !r.rate))
  assert.notEqual(bossLoot(2810).find((x) => x.id === 273125).rate, '100%')
  for (const id of [450, 600]) {
    const rows = bossLoot(id).filter(isShared)
    const each = Math.round((1 - (1 - report.recipe / rows.length) ** 2) * 1000) / 10
    assert.ok(rows.length > 1 && rows.every((x) => x.rate === percent(each)))
    assert.ok(each > odds.bosses[id].recipe / rows.length)
  }
  for (const { encounter } of catalog)
    for (const item of bossLoot(encounter))
      if (['quest', 'mount', 'tribute'].includes(item.source)) assert.equal(item.rate, undefined)
})

test('插件里的几率与桌面端相同，样本数留在资料里', () => {
  const lua = readFileSync(new URL('../addon/ForeverLens_Journal/Odds.lua', import.meta.url), 'utf8')
  assert.match(lua, /^-- Guide data \d+ · [\d-]{10}\n-- Generated by addon-catalog\.mjs/)
  for (const [encounter, { items = {}, rolls, opened, uncertain, ...boss }] of Object.entries(odds.bosses)) {
    const line = lua.match(new RegExp(`^    \\[${encounter}\\]=\\{(.*)\\},$`, 'm'))?.[1]
    assert.equal(line, [
      ...Object.entries(boss).map(([key, value]) => key + '=' + value),
      ...Object.entries(items).map(([id, value]) => `[${id}]=${value ?? 'false'}`),
    ].join(','))
  }
})
