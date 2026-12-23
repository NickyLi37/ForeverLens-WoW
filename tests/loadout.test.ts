import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parseLog } from '../src/parser.ts'
import {
  buildLabel,
  enchant,
  enchantName,
  expectsEnchant,
  gearReport,
  hasLoadout,
  item,
  itemName,
  memberLoadout,
  slots,
  talentBuild,
  teamText,
} from '../src/loadout.ts'
import { preferences } from '../src/locale.ts'
import { exampleBattle } from '../demo.mjs'
import type { Actor } from '../src/model.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL('../src/gear/' + name + '.json', import.meta.url), 'utf8'))
const items = load('items') as {
  icons: string[]
  items: (string | number)[][]
  sets: (string | number)[][]
}
const enchants = load('enchants') as (string | number)[][]
const trees = load('talents') as Record<
  string,
  { tabs: [string, string][]; nodes: (string | number)[][]; arrows: [number, number][] }
>

// The shape the 1.60 client writes: talents, PvP talents, nineteen gear slots, auras.
function snapshot(spec: number, talents: string, gear: string) {
  const row = [
    'COMBATANT_INFO',
    'Player-1',
    0,
    120,
    95,
    152,
    101,
    82,
    ...Array(16).fill(0),
    1650,
    spec,
    talents + ',(0,0,0,0),' + gear + ',[],1,0,0,0',
  ].join(',')
  const text = [
    ['00.000', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'],
    ['00.001', 'ZONE_CHANGE,2981,"海加尔峰",242'],
    ['01.000', 'ENCOUNTER_START,3346,"测试首领",242,20,2981'],
    ['01.001', row],
    [
      '02.000',
      'SPELL_DAMAGE,Player-1,"角色甲",0x514,0,Creature-0-1-2981-9-250077-AA,"测试单位",0xa48,0,333,"技能",4,100,100,-1,4,0,0,0,nil,nil,nil,ST',
    ],
    ['31.000', 'ENCOUNTER_END,3346,"测试首领",242,20,1,30000'],
  ]
    .map(([t, event]) => '12/01/2026 00:00:' + t + '8  ' + event)
    .join('\n')
  const fight = parseLog(text, 'generated.txt').fights[0]
  return fight.actors.find((a) => a.kind === 'player')!
}
const slot = (id = 0, level = 0, permanent = 0, temporary = 0) =>
  id ? `(${id},${level},(${permanent},${temporary},0),(),())` : '(0,0,(),(),())'

test('离线装备、附魔和天赋表结构完整且互相引用有效', () => {
  assert.ok(items.items.length > 15000)
  let last = 0
  const sets = new Set(items.sets.map((s) => s[0]))
  for (const row of items.items) {
    const [id, zh, en, quality, type, icon, kind, set] = row as [
      number,
      string,
      string,
      number,
      number,
      number,
      number,
      number?,
    ]
    assert.ok(id > last, 'item IDs ascend without duplicates')
    last = id
    assert.ok(en && en === en.trim(), 'item ' + id + ' needs an English name')
    assert.ok(!zh || /\p{Script=Han}/u.test(zh), 'Chinese name of ' + id)
    assert.ok(quality >= 0 && quality <= 7 && type > 0 && kind >= 0)
    assert.ok(icon >= 0 && icon < items.icons.length, 'icon for ' + id)
    if (set) assert.ok(sets.has(set), 'set of ' + id)
  }
  const library = JSON.parse(readFileSync('art/manifest.json', 'utf8'))
  for (const name of items.icons) {
    assert.match(name, /^[a-z0-9_-]+$/)
    assert.ok(library.urls['spell/' + name], 'Missing gear texture ' + name)
  }
  assert.equal(new Set(enchants.map((e) => e[0])).size, enchants.length)
  for (const [id, zh, en] of enchants as [number, string, string][]) {
    assert.ok(id > 0 && en)
    assert.doesNotMatch(zh + en, /\$k/, 'unresolved amount in enchant ' + id)
  }
  assert.deepEqual(Object.keys(trees).sort(), [
    '1482',
    '1484',
    '1485',
    '1486',
    '1487',
    '1488',
    '1489',
    '1490',
    '1491',
  ])
  for (const [spec, tree] of Object.entries(trees)) {
    assert.equal(tree.tabs.length, 3)
    const seen = new Set<string>(),
      ids = new Set<number>()
    let capacity = 0
    for (const n of tree.nodes as [
      number,
      number,
      number,
      number,
      number,
      number,
      string,
      string,
    ][]) {
      const [node, tab, row, col, max, spell, zh, en] = n
      assert.ok(tab >= 0 && tab < 3 && row >= 0 && row < 7 && col >= 0 && col < 4, spec + ' grid')
      assert.ok(max >= 1 && max <= 5 && spell > 0)
      assert.ok(en && !en.startsWith('#') && /\p{Script=Han}/u.test(zh), spec + ' talent ' + node)
      const place = tab + '/' + row + '/' + col
      assert.ok(!seen.has(place), spec + ' overlapping talents at ' + place)
      seen.add(place)
      ids.add(node)
      capacity += max
    }
    assert.ok(capacity > 51 * 2, 'class ' + spec + ' has room for many builds')
    for (const [from, to] of tree.arrows) assert.ok(ids.has(from) && ids.has(to))
  }
})

test('开战快照保留永久附魔与武器临时附魔，空栏位不写多余字段', () => {
  const gear = Array.from({ length: 19 }, () => slot())
  gear[4] = slot(16798, 66, 1891)
  gear[15] = slot(228517, 71, 2504, 2629)
  gear[16] = slot(228259, 70)
  const a = snapshot(1482, '[]', '[' + gear.join(',') + ']')
  assert.equal(a.gear?.length, 19)
  assert.deepEqual(a.gear![4], { id: 16798, ilvl: 66, enchant: 1891 })
  assert.deepEqual(a.gear![15], { id: 228517, ilvl: 71, enchant: 2504, temp: 2629 })
  assert.deepEqual(a.gear![16], { id: 228259, ilvl: 70 })
  assert.deepEqual(a.gear![0], { id: 0, ilvl: 0 })
  assert.equal(itemName(16798, false), '奥术师长袍')
  assert.equal(itemName(16798, true), 'Arcanist Robes')
  assert.equal(itemName(999999999, false), '#999999999')
  // The Taiwanese client spells foreign names with 里 and writes 征服 and 觸鬚.
  preferences('zh-TW', false)
  assert.deepEqual(
    [16834, 21329, 21579, 257281, 240923].map((id) => itemName(id, false)),
    ['塞納里奧頭盔', '征服者的皇冠', '克蘇恩的觸鬚', '毛皮襯裡鞋', '表裡之悖'],
  )
  preferences(false, false)
  assert.equal(item(16798)?.quality, 4)
  assert.equal(enchantName(1891, true), 'All Stats +4')
  assert.match(enchantName(2629, false), /法力之油/)
  assert.equal(enchant(424242424), undefined)
})

test('附魔检查只标记常规部位，双手武器不把空副手计入装等', () => {
  const gear = Array.from({ length: 19 }, () => slot())
  gear[0] = slot(16795, 66) // head: optional, never flagged
  gear[4] = slot(16798, 66, 1891)
  gear[7] = slot(16800, 66) // feet: flagged
  gear[8] = slot(16799, 66, 1886)
  gear[15] = slot(228922, 70) // two-hand staff without an enchant
  gear[3] = slot(2575, 1) // shirt never counts
  const a = snapshot(1482, '[]', '[' + gear.join(',') + ']')
  const report = gearReport(a)!
  assert.equal(report.count, 6)
  assert.deepEqual(report.missing, [7, 15])
  assert.equal(report.enchanted, 2)
  assert.equal(report.expected, 4)
  // Sixteen stat slots once the empty off hand is left out. Five carry items.
  assert.equal(report.level, (66 * 4 + 70) / 16)
  assert.deepEqual(
    report.sets.map((s) => [s.en, s.count, s.size]),
    [['Arcanist Regalia', 4, 8]],
  )
  assert.equal(expectsEnchant(16, 228259), false, 'held off-hand items take no enchant')
  assert.equal(expectsEnchant(16, 228702), true, 'shields do')
  assert.equal(expectsEnchant(1, 228247), false)
  assert.equal(gearReport({ ...a, gear: [{ id: 0, ilvl: 0 }] }), undefined)
  assert.equal(slots.length, 19)
})

test('天赋按三系汇总点数，未收录节点计入未知点数', () => {
  const tree = trees['1487']
  const first = tree.nodes.filter((n) => n[1] === 1 && n[2] === 0) as number[][]
  const other = tree.nodes.find((n) => n[1] === 2 && n[2] === 0) as number[]
  const picks = [...first.map((n) => [n[0], n[4]]), [other[0], 1], [987654, 2]]
  const spent = first.reduce((sum, n) => sum + n[4], 0)
  const a = snapshot(
    1487,
    '[' + picks.map(([node, rank]) => `(${node},${node},${rank})`).join(',') + ']',
    '[]',
  )
  const build = talentBuild(a)!
  assert.equal(build.split, '0/' + spent + '/1')
  assert.equal(build.main, 1)
  assert.equal(build.total, spent + 3)
  assert.equal(build.unknown, 2)
  assert.equal(buildLabel(a, false), '神圣 ' + build.split)
  assert.equal(buildLabel(a, true), 'Holy ' + build.split)
  assert.equal(talentBuild({ ...a, spec: 4242 }), undefined)
  assert.equal(hasLoadout(a), true)
  assert.equal(hasLoadout({ ...a, talents: [], gear: [] }), false)
})

test('演示战斗的每位成员都有合法的 51 点天赋与整套装备', () => {
  const fight = parseLog(exampleBattle(), 'demo.txt').fights.find((f) => f.result === 'kill')!
  const team = fight.actors.filter((a) => a.kind === 'player')
  assert.ok(team.length >= 10)
  const rows = team.map((a: Actor) => memberLoadout(a))
  for (const m of rows) {
    const tree = trees[String(m.actor.spec)]
    const build = m.build!
    assert.equal(build.total, 51, 'points of ' + m.actor.spec)
    assert.equal(build.unknown, 0)
    assert.deepEqual(
      [...build.tabs.map((t) => t.points)].sort((a, b) => b - a),
      [31, 20, 0],
    )
    const rank = new Map(m.actor.talents!.map((t) => [t.node, t.rank]))
    const max = new Map(tree.nodes.map((n) => [n[0] as number, n[4] as number]))
    for (const [from, to] of tree.arrows)
      if (rank.get(to)) assert.equal(rank.get(from), max.get(from), 'prerequisite of ' + to)
    for (const tab of build.tabs) {
      let above = 0
      for (let row = 0; row < 7; row++) {
        const here = tab.nodes.filter((n) => n.row === row)
        if (here.some((n) => n.rank))
          assert.ok(above >= row * 5, 'tier ' + row + ' needs ' + row * 5)
        above += here.reduce((sum, n) => sum + n.rank, 0)
      }
    }
    assert.ok(m.gear && m.gear.count >= 14 && m.gear.level > 55)
    for (const g of m.actor.gear!) if (g.id) assert.ok(item(g.id), 'demo item ' + g.id)
  }
  assert.ok(
    rows.some((m) => m.gear!.missing.length),
    'the demo shows an enchant gap',
  )
  assert.ok(rows.some((m) => m.gear!.temp.length))
  const text = teamText(
    rows.slice(0, 2),
    () => '成员',
    () => '猎人',
    false,
  )
  assert.equal(text.split('\n').length, 2)
  assert.match(text, /成员 · 猎人 · \S+ \d+\/\d+\/\d+ · 装等 \d/)
})
