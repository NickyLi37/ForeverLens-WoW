import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { csvCell } from '../src/finder.ts'
import { evidence, tips } from '../src/evidence.ts'
import { taiwan } from '../src/clientNames.ts'
import { preferences, t } from '../src/locale.ts'
import { caption, prepLine, suppliesTable } from '../src/supplyReport.ts'
import { manaReport, manaTable } from '../src/mana.ts'
import { createParser, parseLog } from '../src/parser.ts'
import { canUseItem, supplyKinds, supplyName } from '../src/supplyCatalog.ts'
import {
  buffEvidence,
  kindsOf,
  teamSupplies,
  openingBoosts,
  openingCount,
  openingRoster,
  matchesSupply,
  timeLabel,
  useGroup,
} from '../src/supplies.ts'
import catalog from '../src/consumables.json' with { type: 'json' }

const a = 'Player-1,"Test",0x511,0',
  b = 'Player-2,"Ally",0x514,0'
const version = 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'
const start = 'ENCOUNTER_START,9001,"Opponent",1,5,1'
const stop = 'ENCOUNTER_END,9001,"Opponent",1,5,1,20000'
const snapshot = (tail: string, id = 'Player-1') =>
  [
    'COMBATANT_INFO',
    id,
    ...Array(23).fill(0),
    1482,
    '[]',
    '(0,0,0,0)',
    '[]',
    '[' + tail + ']',
    1,
  ].join(',')
function use(time: number, type: string, id: number, rest = '', from = a, to = a) {
  return time + ' SPELL_' + type + ',' + from + ',' + to + ',' + id + ',"Spell",1' + rest
}
function stamp(line: string) {
  const s = line.indexOf(' ')
  const time = new Date(Date.UTC(2026, 11, 2, 8) + Math.round(Number(line.slice(0, s)) * 1000))
  return '12/2/2026 ' + time.toISOString().slice(11, 23) + '8  ' + line.slice(s + 1)
}
function read(lines: string[]) {
  const rows = ['0 ' + version, '0 ZONE_CHANGE,1,"Test",1', ...lines]
  return parseLog(rows.map(stamp).join('\n'), 'synthetic.txt').fights
}
const run = (...list: string[]) => read(['10 ' + start, ...list, '30 ' + stop])[0]

test('昏睡药水与块根按次归并周期回蓝，提前移除、外来或孤立的跳数不反推用药次数', () => {
  for (const id of [15822, 24360, 21955]) {
    const f = run(
      use(11, 'CAST_SUCCESS', id),
      use(11.01, 'AURA_APPLIED', id, ',BUFF'),
      use(17, 'PERIODIC_ENERGIZE', id, ',300,0,0,3200'),
      use(18, 'PERIODIC_ENERGIZE', id, ',0,300,0,3200'),
      use(18.1, 'PERIODIC_ENERGIZE', id, ',150,150,0,3200', b),
      use(18.2, 'AURA_REMOVED', id, ',BUFF'),
      use(19, 'PERIODIC_ENERGIZE', id, ',100,200,0,3200'),
    )
    const { uses } = teamSupplies(f).find((m) => m.actor.id === 'Player-1')!
    assert.equal(uses.length, 1)
    assert.deepEqual([uses[0].ticks, uses[0].resource, uses[0].waste], [2, 300, 300])
    assert.match(caption(uses[0], false), /300 溢出 · 2 跳回蓝/)
    const report = manaReport(f)
    const { sources, mechanisms } = report.members[0]
    assert.deepEqual([sources[0].amount, sources[0].waste, sources[0].uses], [550, 650, 1])
    assert.equal(mechanisms.length, 0)
    assert.deepEqual(manaTable(roster(f, true), report)[1].slice(19, 22), [4, 1, 1])
    const loose = run(use(13, 'PERIODIC_ENERGIZE', id, ',70,0,0,3200'))
    assert.equal(teamSupplies(loose)[0].uses.length, 0)
    assert.equal(manaReport(loose).members[0].sources[0].uses, undefined)
    const late = run(use(11, 'CAST_SUCCESS', id), use(25, 'PERIODIC_ENERGIZE', id, ',300,0,0,3200'))
    assert.equal(teamSupplies(late)[0].uses[0].ticks, undefined)
    assert.equal(manaReport(late).members[0].mechanisms[0].state, 'cast')
  }
})

test('法力药水的名称、旧名称和物品分类均可查找', () => {
  for (const [id, name] of [[438, '次级'], [17530, '超强']] as const) {
    assert.ok(matchesSupply(id, name + '法力恢复'))
    assert.ok(matchesSupply(id, name + '法力药水'))
    assert.ok(matchesSupply(id, '蓝药'))
  }
})

test('开战快照与属性食物、经验加成、仅见后续变化分列', () => {
  const f = run(
    '10 ' + snapshot('Player-1,17628,1,Player-1,1243969,1,Player-1,17628,1'),
    '10 ' + snapshot('Player-2,1248420,1,Player-2,9999999,2', 'Player-2'),
    use(18, 'AURA_REFRESH', 1459, ',BUFF', b),
    use(19, 'AURA_APPLIED', 17538, ',BUFF'),
    use(20, 'AURA_REFRESH', 17538, ',BUFF'),
    use(28, 'AURA_REMOVED', 17538, ',BUFF'),
  )
  const rows = teamSupplies(f)
  assert.equal(openingCount(rows, 'flask'), 1)
  assert.equal(openingCount(rows, 'food'), 1)
  assert.equal(openingCount(rows, 'xp'), 1)
  assert.equal(openingCount(rows, 'elixir'), 0)
  assert.equal(rows[0].buffs.filter((x) => x.id === 17628).length, 1)
  assert.equal(rows[0].buffs.find((x) => x.id === 1459)?.status, 'partial')
  assert.equal(rows[0].buffs.find((x) => x.id === 17538)?.duration, 9)
  assert.equal(rows[1].buffs.find((x) => x.id === 9999999)?.stacks, 2)
  assert.equal(rows.flatMap((x) => x.uses).length, 0)
  assert.equal(teamSupplies(f), rows)
})
test('普通药水只采本次战斗前 30 秒的成功使用，快照仍然生效不算再喝一次', () => {
  const [f, g] = read([
    use(2, 'CAST_SUCCESS', 1251940),
    '10 ' + start,
    '10 ' + snapshot('Player-1,1251940,1'),
    use(10.1, 'AURA_APPLIED', 1251940, ',BUFF'),
    use(21, 'AURA_REMOVED', 1251940, ',BUFF'),
    '30 ' + stop,
    '31 ' + start,
    '31 ' + snapshot(''),
    '51 ' + stop,
  ])
  const list = teamSupplies(f)[0].uses
  assert.equal(list.length, 1)
  assert.deepEqual([list[0].evidence, list[0].end, timeLabel(list[0].t)], ['prep', 11, '−00:08'])
  assert.deepEqual(teamSupplies(g)[0].uses, [])
  assert.deepEqual(teamSupplies(g)[0].actor.opening, [])
  const h = read([
    use(2, 'CAST_SUCCESS', 1251940),
    '33 ' + start,
    '33 ' + snapshot(''),
    '53 ' + stop,
  ])[0]
  assert.equal(teamSupplies(h)[0].uses.length, 0)
})
test('瞬发回蓝、符文扣血和过量治疗按成功时间配对。ENERGIZE 不混入事件统计', () => {
  const f = run(
    use(11, 'ENERGIZE', 17531, ',1000,809,0,3000'),
    use(11, 'ENERGIZE', 17531, ',1000,809,0,3000'),
    use(11.01, 'CAST_SUCCESS', 17531),
    use(11.01, 'CAST_SUCCESS', 17531),
    use(12, 'DAMAGE', 27869, ',800,800,-1,1,0,0,0,nil,nil,nil,ST'),
    use(12.01, 'CAST_SUCCESS', 27869),
    use(12.02, 'ENERGIZE', 27869, ',1200,0,0,3000'),
    use(14, 'HEAL', 17534, ',1600,1600,400,0,nil'),
    use(14, 'CAST_SUCCESS', 17534),
    use(15, 'ENERGIZE', 9512, ',92,8,3,100'),
    use(16, 'ENERGIZE', 17531, ',1000,0,0,2000', b),
    use(17, 'ENERGIZE', 27869, ',-50,5,0'),
    use(20, 'ENERGIZE', 12345, ',500,0,0,500'),
  )
  const [m] = teamSupplies(f)
  assert.equal(f.restores?.length, 4)
  assert.equal(f.events.filter((e) => e.kind === 'heal').length, 1)
  assert.equal(m.uses.length, 4)
  const [mana, rune, health, tea] = m.uses
  assert.deepEqual([mana.t, mana.resource, mana.waste, mana.evidence], [1.01, 1000, 809, 'cast'])
  assert.deepEqual([rune.cost, rune.resource, rune.kind], [800, 1200, 'rune'])
  assert.deepEqual([health.heal, health.overheal], [1200, 400])
  assert.deepEqual([tea.power, tea.resource, tea.waste, tea.evidence], [3, 92, 8, 'effect'])
})
test('开战信息缺失或损坏时仍可显示战中记录，队友的效果与消失事件均不归作本人使用', () => {
  const f = run(
    '10 ' + snapshot('Player-1,17628'),
    '10 ' + snapshot('Player-2,xxx,1', 'Player-2'),
    use(12, 'AURA_REMOVED', 17538, ',BUFF'),
    use(13, 'AURA_REFRESH', 1251940, ',BUFF'),
    use(14, 'AURA_APPLIED', 1251940, ',BUFF', b),
    use(15, 'HEAL', 17534, ',300,300,0,0,nil', b),
    use(16, 'AURA_APPLIED', 1251932, ',BUFF'),
    use(16.2, 'AURA_REFRESH', 1251932, ',BUFF'),
    use(18, 'AURA_REMOVED', 1251932, ',BUFF'),
  )
  const rows = teamSupplies(f)
  assert.equal(
    rows.every((m) => m.actor.opening === undefined),
    true,
  )
  const uses = rows.flatMap((m) => m.uses)
  assert.deepEqual(
    uses.map((u) => [u.id, u.end, u.evidence]),
    [[1251932, 8, 'effect']],
  )
  assert.equal(openingCount(rows, 'elixir'), 0)
})
test('可按中英文类别、药水、属性、技能编号查找，装主动和食物不计作回蓝药水', () => {
  for (const [id, row] of Object.entries(catalog)) {
    assert.ok(+id > 0 && Object.hasOwn(supplyKinds, row[0]))
    assert.equal(row.length, 3)
    assert.ok(row[1] && row[2])
  }
  assert.equal(useGroup('mending'), 'burst')
  assert.equal(useGroup('gear'), 'utility')
  assert.equal(canUseItem(1248420), false)
  assert.equal(matchesSupply(1248420, '食物 敏捷'), true)
  assert.equal(matchesSupply(17531, '#17531 蓝药'), true)
  assert.equal(matchesSupply(17531, '#1753'), false)
  assert.equal(matchesSupply(17531, 'major mana'), true)
  assert.equal(matchesSupply(18385, '蓝药'), false)
  assert.equal(supplyName(9999999, false), '#9999999')
})
test('准备窗口拒绝以队友为目标的施放，保留无目标自用记录', () => {
  const [f] = read([
    use(3, 'CAST_SUCCESS', 17534, '', a, b),
    use(6, 'CAST_SUCCESS', 17531, '', a, '0000000000000000,nil,0,0'),
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    use(15, 'HEAL', 777, ',100,100,0,0,nil'),
    '30 ' + stop,
  ])
  assert.deepEqual(
    teamSupplies(f).flatMap((m) => m.uses.map((u) => [u.t, u.id])),
    [[-4, 17531]],
  )
})

test('本地问答与可选发送预览只列所选角色和时间的药水证据，隐藏角色标识和负时间跳转', () => {
  const [f] = read([
    use(2, 'CAST_SUCCESS', 1251940),
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    '10 ' + snapshot('Player-2,17628', 'Player-2'),
    use(11, 'CAST_SUCCESS', 17531),
    use(11, 'ENERGIZE', 17531, ',1000,809,0,3000'),
    use(12, 'CAST_SUCCESS', 27869, '', b, b),
    use(15, 'CAST_SUCCESS', 17534),
    '30 ' + stop,
  ])
  const { preview, report } = evidence(f, {}, '爆发药、蓝药、血药和符文什么时候用的？')
  assert.match(report, /使用记录 4/)
  assert.match(report, /−00:08.000/)
  assert.match(report, /00:01.000 .*特效法力药水.*809 溢出/)
  assert.match(report, /00:02.000 .*黑暗符文/)
  assert.ok(preview.includes(report))
  assert.doesNotMatch(report, /Test|Ally|Player-/)
  const prep = tips(f, {}, '谁的开战快照里没看到合剂或食物？')
  assert.match(prep, /合剂 · 1 \/ 1/)
  assert.match(prep, /属性食物 · 0 \/ 1/)
  assert.match(prep, /缺快照/)
  assert.doesNotMatch(
    tips(f, { who: 'Player-1', from: 0, to: 1.5 }, '消耗品'),
    /黑暗符文|特效治疗药水|特效狂乱药水/,
  )
  assert.doesNotMatch(tips(f, {}, '蓝药'), /黑暗符文|特效治疗药水|特效狂乱药水/)
  preferences(true, false)
  try {
    const q = evidence(f, {}, 'When did Ally use runes?')
    assert.match(q.report, /Dark Rune/)
    assert.doesNotMatch(q.report, /Major Mana/)
    assert.doesNotMatch(q.preview, /\bAlly\b|Player-/i)
    assert.match(
      tips(f, {}, 'Which pull snapshots lack a flask or food buff?'),
      /Unknown \(missing snapshot\)/,
    )
  } finally {
    preferences(false, false)
  }
})

test('导出可见名单与使用记录，缺快照和无记录分开，遮名和 CSV 表格安全沿用界面设置', () => {
  const [f] = read([
    use(8, 'CAST_SUCCESS', 1251940),
    '10 ' + start,
    '10 ' + snapshot(''),
    '10 ' + snapshot('Player-2,17628', 'Player-2'),
    use(13, 'CAST_SUCCESS', 17531),
    '30 ' + stop,
  ])
  const rows = teamSupplies(f)
  const data = suppliesTable(
    rows,
    rows.flatMap((m) => m.uses).filter((u) => u.t < 0),
    roster(f, true).name,
    false,
  )
  assert.ok(data.every((row) => row.length === data[0].length))
  assert.equal(data.length, 3)
  assert.ok(data.some((row) => row.includes('未知')))
  assert.ok(data.some((row) => row.includes('未见')))
  assert.ok(data.some((row) => row.includes(-2)))
  assert.doesNotMatch(JSON.stringify(data), /Ally|Test|Player-|17531/)
  assert.equal(csvCell('-2'), '"\'-2"')
  assert.equal(csvCell(-2), '"-2"')
  assert.ok(csvCell('\u200b=CMD').startsWith('"\''))
  assert.ok(csvCell('\t＋CMD').startsWith('"\''))
})

test('复制统计只有首领名和人数，没有依据的种类不写', () => {
  const [f] = read([
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    '10 ' + snapshot('', 'Player-2'),
    '30 ' + stop,
  ])
  const line = prepLine(f, teamSupplies(f), false)
  assert.match(line, /^[^：]+ 开战准备：合剂 1\/2 · 药剂 0\/2 · 属性食物 0\/2 · 世界增益 0\/2$/)
  assert.doesNotMatch(line + prepLine(f, teamSupplies(f), true), /Ally|Test|Player-/)
  assert.match(prepLine(f, teamSupplies(f), true), / at the pull: Flask 1\/2, Elixir 0\/2, Food 0\/2, World buff 0\/2$/)
  // Without a snapshot nobody can say who had what.
  const [g] = read(['10 ' + start, use(13, 'CAST_SUCCESS', 17531), '30 ' + stop])
  assert.equal(prepLine(g, teamSupplies(g), false), '')
  // The Taiwanese name of a boss is found by the whole name, not inside the finished line.
  try {
    preferences('zh-TW', false)
    const boss = { ...f, encounter: 3484, name: '阿梅斯拉克斯' }
    assert.ok(t(prepLine(boss, teamSupplies(f), false)).startsWith(taiwan.bosses[3484] + ' 開戰準備：'))
  } finally {
    preferences(false, false)
  }
})

const flask = 1293741
const none = '0000000000000000,nil,0,0'
const drink = (t: number, spell = flask, who = a) => use(t, 'CAST_SUCCESS', spell, '', who, none)
const applied = (t: number, spell = flask, who = a) =>
  use(t, 'AURA_APPLIED', spell, ',BUFF', who, who)
const removed = (t: number, spell = flask, who = a) =>
  use(t, 'AURA_REMOVED', spell, ',BUFF', who, who)

test('自然侵攻合剂超出普通战前窗口，原始快照、推定开场与成功施放分别保留', () => {
  const [f, next] = read([
    applied(6.923),
    drink(6.924),
    drink(6.924),
    '60 ' + start,
    '60 ' + snapshot('Player-1,1248420,1'),
    '60 ' + snapshot('Player-2,17628,1', 'Player-2'),
    '61 UNIT_DIED,' + none + ',' + a + ',0',
    '80 ' + stop,
    '90 ' + start,
    '90 ' + snapshot('Player-1,1293741,1'),
    '110 ' + stop,
  ])
  const rows = teamSupplies(f)
  const [hunter] = rows
  assert.deepEqual(
    hunter.actor.opening?.map((x) => x.spell),
    [1248420],
  )
  assert.equal(openingCount(rows, 'flask'), 2)
  assert.equal(openingCount(rows, 'food'), 1)
  const status = hunter.buffs.find((x) => x.id === flask)!
  assert.equal(status.origin, 'aura')
  assert.equal(status.status, 'opening')
  assert.equal(status.duration, 20)
  assert.equal(status.until, 7200 - 53.076)
  assert.equal(buffEvidence(status, false), '战前光环 −00:53.077 · 推定开场')
  assert.equal(buffEvidence(status, true), 'Pre-pull aura −00:53.077 · Inferred at pull')
  assert.deepEqual(
    hunter.uses.map((u) => [u.id, u.t, u.evidence]),
    [[flask, -53.076, 'prep']],
  )
  assert.equal(useGroup('flask'), 'flask')
  assert.equal(f.events.length, 1)
  const [second] = teamSupplies(next)
  assert.deepEqual(second.uses, [])
  assert.equal(second.buffs.length, 1)
  assert.equal(buffEvidence(second.buffs[0], false), '开战快照')
  assert.equal(second.buffs[0].caster, 'Player-1')
  assert.equal(second.buffs[0].until, 7200 - 83.076)
})

test('缺失快照也保留战前证据，单见施放不算已生效，单见光环不算喝了一瓶', () => {
  const [f] = read([
    applied(5),
    drink(7, 17628, b),
    '10 ' + start,
    use(12, 'CAST_SUCCESS', 99999),
    use(12, 'CAST_SUCCESS', 99999, '', b, b),
    '30 ' + stop,
  ])
  const rows = teamSupplies(f)
  assert.equal(rows.length, 2)
  assert.ok(rows.every((m) => !m.actor.opening))
  assert.equal(openingRoster(rows, 'flask').length, 1)
  assert.equal(openingRoster(rows, 'food').length, 0)
  assert.equal(openingCount(rows, 'flask'), 1)
  assert.equal(rows[0].uses.length, 0)
  assert.equal(rows[1].buffs.length, 0)
  assert.deepEqual(
    rows[1].uses.map((x) => x.t),
    [-3],
  )
  const csv = suppliesTable(
    rows,
    rows.flatMap((x) => x.uses),
    roster(f, true).name,
    false,
  )
  assert.ok(csv[1].includes('缺失') && csv[1].includes('自然侵攻合剂'))
  assert.ok(csv[1].includes('#1293741 · 战前光环 −00:05.000 · 推定开场'))
  assert.equal(csv[2][2], '未知')
  assert.doesNotMatch(JSON.stringify(csv), /Test|Ally|Player-/)
  const response = tips(f, {}, '合剂')
  assert.match(response, /合剂 · 1 \/ 1 · 快照 0 · 推定 1/)
  assert.match(response, /战前光环/)
  assert.match(response, /使用记录 1/)
})

test('合剂拒绝跨成员、宠物、未完成施放和同名配方法术，移除或降层不可倒推生效', () => {
  const pet = 'Pet-0-1-1-1-1-2,"Pet",0x1111,0'
  const [f] = read([
    use(1, 'CAST_START', flask),
    use(2, 'CAST_SUCCESS', flask, '', a, b),
    use(3, 'AURA_APPLIED', flask, ',BUFF', b, a),
    use(4, 'AURA_APPLIED', flask, ',BUFF', pet, a),
    use(5, 'AURA_REMOVED_DOSE', flask, ',BUFF,1'),
    use(6, 'AURA_APPLIED', flask, ',DEBUFF'),
    drink(7, 1293560),
    applied(8, flask, pet),
    drink(8, flask, pet),
    '10 ' + start,
    '10 ' + snapshot(''),
    '10 ' + snapshot('', 'Player-2'),
    removed(12),
    use(14, 'AURA_APPLIED', flask, ',BUFF', b, a),
    '30 ' + stop,
  ])
  const rows = teamSupplies(f)
  assert.equal(openingCount(rows, 'flask'), 0)
  assert.equal(rows.flatMap((m) => m.uses).length, 0)
  assert.equal(rows[0].buffs[0].status, 'partial')
  assert.equal(rows[0].buffs[0].duration, 0)
  assert.equal(rows[1].buffs.length, 0)
})

test('战前刷新后只归账一次，移除、替换和重用分别保留真实区间端点', () => {
  const [f, next] = read([
    use(9.603, 'AURA_REFRESH', flask, ',BUFF'),
    drink(9.604),
    '10 ' + start,
    '10 ' + snapshot(''),
    removed(14),
    applied(15),
    drink(15.001),
    applied(19, 17626),
    removed(20),
    '30 ' + stop,
    '32 ' + start,
    '32 ' + snapshot(''),
    '52 ' + stop,
  ])
  const [row] = teamSupplies(f)
  const natural = row.buffs.find((x) => x.id === flask)!
  assert.deepEqual(
    row.uses.map((u) => [u.t, u.end]),
    [
      [-0.396, 4],
      [5.001, 10],
    ],
  )
  assert.equal(natural.duration, 8)
  assert.deepEqual(
    natural.ranges.map(({ first, last }) => [first, last]),
    [
      [0, 4],
      [5, 9],
    ],
  )
  assert.equal(natural.ranges[0].start, undefined)
  assert.equal(natural.ranges[0].stop, f.events[0])
  assert.equal(natural.ranges[1].start, f.events[1])
  assert.equal(natural.ranges[1].stop, f.events[3])
  assert.equal(row.buffs.find((x) => x.id === 17626)!.duration, 11)
  assert.deepEqual(
    openingBoosts(next.actors[0]).map((x) => x.id),
    [17626],
  )
  assert.deepEqual(teamSupplies(next)[0].uses, [])
})

test('跨区重发与后续快照均不重置两小时上限，过期后不能沿用', () => {
  const [first, nearEnd, expired] = read([
    drink(10),
    applied(10.001),
    '60 ' + start,
    '60 ' + snapshot('Player-1,1293741,1'),
    '80 ' + stop,
    ...Array.from({ length: 11 }, (_, i) => (i + 1) * 600 + ' MAP_CHANGE,1'),
    applied(7202),
    '7203 ZONE_CHANGE,2,"Other",1',
    '7205 ' + start,
    '7205 ' + snapshot(''),
    '7225 ' + stop,
    '7230 ' + start,
    '7230 ' + snapshot(''),
    '7250 ' + stop,
  ])
  assert.equal(teamSupplies(first)[0].uses.length, 1)
  const [m] = teamSupplies(nearEnd)
  assert.equal(m.buffs[0].duration, 5)
  assert.equal(m.buffs[0].ranges[0].stop, undefined)
  assert.equal(m.uses.length, 0)
  assert.deepEqual(teamSupplies(expired)[0].buffs, [])
})

test('当前快照优先于此前快照，缺失光环只沿用未过期且未移除的同一合剂', () => {
  const pulls = read([
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    '30 ' + stop,
    '35 ' + start,
    '35 ' + snapshot(''),
    '55 ' + stop,
    '60 ' + start,
    '60 ' + snapshot('Player-1,1293741,1'),
    '80 ' + stop,
    removed(82),
    '90 ' + start,
    '90 ' + snapshot(''),
    '110 ' + stop,
  ])
  const records = pulls.map((f) => teamSupplies(f)[0])
  assert.deepEqual(
    records.map((m) => m.buffs.map((x) => [x.id, x.origin])),
    [[[17628, 'snapshot']], [[17628, 'previous']], [[flask, 'snapshot']], []],
  )
  assert.equal(
    buffEvidence(records[1].buffs[0], true),
    'Prior snapshot −00:25.000 · Inferred at pull',
  )
  assert.equal(records.flatMap((m) => m.uses).length, 0)
})

test('新日志头、长时间中断和时钟回拨均切断合剂推定与战前归账', () => {
  for (const boundary of ['6 ' + version, '905 MAP_CHANGE,1', '2 MAP_CHANGE,1']) {
    const t = Number(boundary.split(' ')[0]) + 10
    const [f] = read([
      applied(5),
      drink(5),
      boundary,
      t + ' ' + start,
      t + ' ' + snapshot(''),
      t + 20 + ' ' + stop,
    ])
    const row = teamSupplies(f)[0]
    assert.deepEqual(row.buffs, [])
    assert.deepEqual(row.uses, [])
  }
})

test('小怪期间喝合剂不会再算入首领战前，最后一次伤害后的施放仍归下一场', () => {
  const hit = (time: number) =>
    use(time, 'DAMAGE', 7, ',50,50,-1,1,0,0,0,nil,nil,nil,ST', a, 'Creature-1,"Mob",0xa48,0')
  const [pack, boss] = read([
    hit(1),
    hit(2),
    applied(3),
    drink(3),
    hit(4),
    hit(5),
    use(6, 'CAST_SUCCESS', 17531),
    '10 ' + start,
    '10 ' + snapshot(''),
    '30 ' + stop,
  ])
  assert.equal(pack.result, 'pack')
  const [p, q] = [pack, boss].map((x) => teamSupplies(x)[0])
  assert.deepEqual(
    p.uses.map((u) => u.id),
    [flask],
  )
  assert.deepEqual(
    q.uses.map((u) => [u.id, u.t]),
    [[17531, -4]],
  )
  assert.equal(openingCount([q], 'flask'), 1)
})

test('实时导入发布后继续追踪光环，不重放历史使用记录', () => {
  const parser = createParser('live.txt')
  for (const row of [
    '0 ' + version,
    applied(3),
    drink(3),
    '55 ' + start,
    '55 ' + snapshot(''),
    '75 ' + stop,
  ])
    parser.push(stamp(row))
  const first = parser.drain(2000).fights[0]
  assert.equal(teamSupplies(first)[0].uses.length, 1)
  for (const row of ['80 ' + start, '80 ' + snapshot(''), removed(94), '100 ' + stop])
    parser.push(stamp(row))
  const next = parser.finish().fights
  assert.equal(next.length, 1)
  const status = teamSupplies(next[0])[0]
  assert.equal(status.uses.length, 0)
  assert.equal(status.buffs[0].duration, 14)
  assert.equal(teamSupplies(first)[0].buffs[0].duration, 20)
})

test('中英合剂名、同音写法和技能编号均能检索，精确问题只给匹配使用证据', () => {
  for (const query of ['自然侵攻合剂', '自然轻功合剂', 'Natural Aggression', '#1293741'])
    assert.equal(matchesSupply(flask, query), true)
  assert.equal(matchesSupply(1293742, '自然轻功合剂'), false)
  assert.equal(matchesSupply(17628, '至高能量'), true)
  assert.equal(matchesSupply(1293743, '自然迅捷合剂'), true)
  const [f] = read([
    applied(3),
    drink(3),
    applied(4, 17628, b),
    drink(4, 17628, b),
    '60 ' + start,
    '60 ' + snapshot(''),
    '60 ' + snapshot('Player-2,17628,1', 'Player-2'),
    use(65, 'CAST_SUCCESS', 17531),
    '80 ' + stop,
  ])
  const answer = tips(f, {}, '自然轻功合剂呢？')
  assert.match(answer, /自然侵攻合剂 · 1 \/ 2/)
  assert.match(answer, /−00:57.000/)
  assert.match(answer, /使用记录 1/)
  assert.doesNotMatch(answer, /超级能量合剂|特效法力药水|Player-|Test|Ally/)
  assert.match(tips(f, { from: 0 }, '合剂'), /使用记录 0/)
  preferences(true, false)
  try {
    const english = tips(f, {}, '#1293741')
    assert.match(english, /Flask of Natural Aggression/)
    assert.match(english, /Inferred at pull/)
    assert.match(english, /Pre-pull cast/)
    assert.doesNotMatch(english, /Supreme Power|Player-|Test|Ally/)
  } finally {
    preferences(false, false)
  }
})

test('开怪同一毫秒按日志顺序区分战前和战中，流式导入和完整导入一致且不重算', () => {
  const lines = [
    applied(10),
    drink(10),
    '10 ' + start,
    '10 ' + snapshot(''),
    '10 ' + snapshot('', 'Player-2'),
    drink(10),
    drink(10, 17626, b),
    applied(10, 17626, b),
    '30 ' + stop,
    '40 ' + start,
    '40 ' + snapshot(''),
    '40 ' + snapshot('', 'Player-2'),
    '60 ' + stop,
  ]
  const all = read(lines)
  const parser = createParser('synthetic.txt')
  const live = []
  for (const line of ['0 ' + version, '0 ZONE_CHANGE,1,"Test",1', ...lines]) {
    parser.push(stamp(line))
    if (line.endsWith(stop)) live.push(...parser.drain(2000).fights)
  }
  live.push(...parser.finish().fights)
  assert.deepEqual(live, all)
  const rows = teamSupplies(all[0])
  assert.deepEqual(
    rows.map((m) => m.uses.map((v) => [v.t, v.evidence])),
    [[[0, 'prep']], [[0, 'cast']]],
  )
  assert.equal(openingCount(rows, 'flask'), 1)
  assert.equal(rows[0].buffs[0].origin, 'aura')
  assert.equal(rows[1].buffs[0].status, 'applied')
  assert.equal(teamSupplies(all[1]).flatMap((m) => m.uses).length, 0)
  assert.equal(openingCount(teamSupplies(all[1]), 'flask'), 2)
  const csv = suppliesTable(
    rows,
    rows.flatMap((m) => m.uses),
    roster(all[0], true).name,
    false,
  )
  assert.ok(csv[1].includes('战前施放成功（与开怪同毫秒）'))
  assert.ok(csv[2].includes('使用成功'))
  assert.match(tips(all[0], {}, '合剂'), /使用记录 2/)
  assert.match(tips(all[0], { from: 0 }, '合剂'), /使用记录 1/)
  assert.doesNotMatch(tips(all[0], { who: 'Player-1' }, '合剂'), /00:00\.000/)
})

test('缺少新字段的旧存档仍保留原始快照、战前成功时间和未知状态', () => {
  const old = run('10 ' + snapshot(''))
  const actor = old.actors[0]
  actor.opening = [{ spell: flask, stacks: 1 }]
  actor.prep = [{ spell: 17531, t: -3 }]
  const [legacy] = teamSupplies(JSON.parse(JSON.stringify(old)))
  assert.equal(legacy.buffs[0].origin, 'snapshot')
  assert.equal(legacy.buffs[0].duration, 20)
  assert.deepEqual(
    legacy.uses.map((u) => [u.id, u.evidence, u.t]),
    [[17531, 'prep', -3]],
  )
  delete actor.opening
  delete actor.prep
  const [missing] = teamSupplies(JSON.parse(JSON.stringify(old)))
  assert.deepEqual(missing.buffs, [])
  assert.deepEqual(missing.uses, [])
  assert.equal(openingRoster([missing], 'flask').length, 0)
})

test('战前已移除的合剂记录施放和结束时间，不计开场覆盖，也不以回复信号虚增合剂施放', () => {
  const [f] = read([
    drink(2),
    applied(2.001),
    removed(5),
    '10 ' + start,
    '10 ' + snapshot(''),
    use(12, 'HEAL', flask, ',300,300,100,0,nil'),
    use(14, 'ENERGIZE', flask, ',200,0,0,1000'),
    '30 ' + stop,
  ])
  const [m] = teamSupplies(f)
  assert.deepEqual(
    m.uses.map((v) => [v.t, v.end]),
    [[-8, -5]],
  )
  assert.deepEqual(m.buffs, [])
  assert.equal(f.restores, undefined)
})

test('开怪前后同批符文和药水的回复不重算，扣血与最近一次施放配对', () => {
  const [f] = read([
    use(9.62, 'CAST_SUCCESS', 27869),
    use(9.7, 'CAST_SUCCESS', 17534),
    use(9.8, 'CAST_SUCCESS', 17531),
    '10 ' + start,
    '10 ' + snapshot(''),
    use(10.01, 'DAMAGE', 27869, ',810,810,-1,1,0,0,0,nil,nil,nil,ST'),
    use(10.02, 'ENERGIZE', 27869, ',1200,30,0,3000'),
    use(10.08, 'HEAL', 17534, ',1200,1200,200,0,nil'),
    use(10.1, 'CAST_SUCCESS', 17531),
    use(10.11, 'ENERGIZE', 17531, ',950,50,0,2000'),
    '30 ' + stop,
  ])
  const [m] = teamSupplies(f)
  assert.equal(m.uses.length, 4)
  const [rune, health, pre, combat] = m.uses
  assert.deepEqual([rune.t, rune.resource, rune.waste, rune.cost], [-0.38, 1200, 30, 810])
  assert.deepEqual([health.t, health.heal, health.overheal], [-0.3, 1000, 200])
  assert.equal(pre.resource, undefined)
  assert.deepEqual([combat.t, combat.resource], [0.1, 950])
})

test('只有成功施放和开场快照时，以施放时间封顶，不从快照重新计两小时', () => {
  const [f] = read([
    drink(10),
    ...Array.from({ length: 11 }, (_, i) => (i + 1) * 600 + ' MAP_CHANGE,1'),
    '7209.500 ' + start,
    '7209.500 ' + snapshot('Player-1,1293741,1'),
    '7229.500 ' + stop,
  ])
  const [member] = teamSupplies(f)
  assert.equal(member.buffs[0].origin, 'snapshot')
  assert.equal(member.buffs[0].duration, 0.5)
  assert.equal(member.uses[0].t, -7199.5)
})

test('明确驱散终止合剂覆盖，下次开战不沿用，重复的移除通知也不产生新施放', () => {
  const [f, next] = read([
    drink(1),
    applied(1.001),
    '10 ' + start,
    '10 ' + snapshot(''),
    use(14, 'DISPEL', 500, ',1293741,"Aura",1,BUFF', b),
    removed(14.001),
    '30 ' + stop,
    '31 ' + start,
    '31 ' + snapshot(''),
    '51 ' + stop,
  ])
  const [member] = teamSupplies(f)
  assert.equal(member.buffs[0].duration, 4)
  assert.equal(member.buffs[0].ranges[0].stop?.kind, 'dispel')
  assert.equal(member.uses.length, 1)
  assert.equal(member.uses[0].end, 4)
  assert.equal(member.buffs[0].removed, 4)
  assert.deepEqual(teamSupplies(next)[0].buffs, [])
})

test('战中合剂升降层既不产生覆盖，也不替换另一种合剂，开战后继续沿用原来的证据', () => {
  const [f, next] = read([
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    use(12, 'AURA_REMOVED_DOSE', flask, ',BUFF,1'),
    use(13, 'AURA_APPLIED_DOSE', flask, ',BUFF,2'),
    use(14, 'AURA_APPLIED', flask, ',BUFF', b, a),
    use(15, 'AURA_APPLIED', flask, ',DEBUFF'),
    '30 ' + stop,
    '35 ' + start,
    '35 ' + snapshot(''),
    '55 ' + stop,
  ])
  for (const fight of [f, next]) {
    const [member] = teamSupplies(fight)
    assert.deepEqual(
      member.buffs.map((b) => [b.id, b.duration]),
      [[17628, 20]],
    )
    assert.equal(member.uses.length, 0)
  }
})

test('跨过两小时后重发光环不延长时长，明确换瓶时从新光环起算并保留毫秒边界', () => {
  for (const pair of [
    [applied(7214), drink(7214.001)],
    [drink(7213.999), applied(7214)],
  ]) {
    const [f] = read([
      drink(10),
      applied(10.001),
      ...Array.from({ length: 11 }, (_, i) => (i + 1) * 600 + ' MAP_CHANGE,1'),
      '7209.600 ' + start,
      '7209.600 ' + snapshot('Player-1,1293741,1'),
      applied(7210.001),
      ...pair,
      '7229.600 ' + stop,
    ])
    const [member] = teamSupplies(f)
    assert.deepEqual(
      member.buffs[0].ranges.map((r) => [r.first, r.last]),
      [
        [0, 0.4],
        [4.4, 20],
      ],
    )
    assert.equal(member.buffs[0].ranges[1].start?.t, 4.4)
    assert.equal(member.uses.length, 2)
  }
})

test('移除和下一次施放同毫秒时，旧合剂的结束时间不会误标给刚喝的新合剂', () => {
  const [f] = read([
    drink(5),
    applied(5.001),
    '10 ' + start,
    '10 ' + snapshot(''),
    removed(14),
    drink(14),
    applied(14),
    removed(17),
    '30 ' + stop,
  ])
  const [member] = teamSupplies(f)
  assert.deepEqual(
    member.uses.map((u) => [u.t, u.end]),
    [
      [-5, 4],
      [4, 7],
    ],
  )
  assert.deepEqual(
    member.buffs[0].ranges.map((r) => [r.first, r.last]),
    [
      [0, 4],
      [4, 7],
    ],
  )
})

test('改喝不同合剂时停止旧的覆盖，仅有新合剂施放不推定新覆盖', () => {
  const [f, next] = read([
    '10 ' + start,
    '10 ' + snapshot('Player-1,17628,1'),
    drink(12),
    '30 ' + stop,
    '35 ' + start,
    '35 ' + snapshot(''),
    '55 ' + stop,
  ])
  const [member] = teamSupplies(f)
  assert.deepEqual(
    member.buffs.map((b) => [b.id, b.duration]),
    [[17628, 2]],
  )
  assert.equal(member.buffs[0].ranges[0].stop, f.events[0])
  assert.deepEqual(
    member.uses.map((u) => u.id),
    [flask],
  )
  assert.deepEqual(teamSupplies(next)[0].buffs, [])
})

test('同帧降层与驱散只减层，一次完整驱散或偷取会截断开场增益', () => {
  const f = run(
    '10 ' + snapshot('Player-1,17538,3,Player-1,16609,1'),
    use(11, 'AURA_REMOVED_DOSE', 17538, ',BUFF,2'),
    use(11, 'DISPEL', 500, ',17538,"Aura",1,BUFF', b),
    use(12, 'DISPEL', 500, ',17538,"Aura",1,BUFF', b),
    use(12, 'AURA_REMOVED_DOSE', 17538, ',BUFF,1'),
    use(13, 'STOLEN', 500, ',16609,"Aura",1,BUFF', b),
    use(15, 'DISPEL', 500, ',17538,"Aura",1,BUFF', b),
  )
  const [member] = teamSupplies(f)
  assert.deepEqual(
    member.buffs.map((b) => [b.id, b.duration, b.ranges.length, b.ranges[0].stop?.kind]),
    [
      [17538, 5, 1, 'dispel'],
      [16609, 3, 1, 'dispel'],
    ],
  )
  assert.equal(member.uses.length, 0)
})

test('施法者缺失保留未知，同毫秒明确施加可补来源，其他角色的存档推定无效', () => {
  const snapshotLine = '10 ' + snapshot('0000000000000000,1293741,1,Creature-1,22888,1')
  const [unknown] = teamSupplies(run(snapshotLine))
  assert.equal(unknown.buffs[0].caster, undefined)
  assert.equal(unknown.buffs[1].caster, 'Creature-1')
  const [known] = teamSupplies(run(snapshotLine, applied(10)))
  assert.equal(known.buffs[0].caster, 'Player-1')
  assert.equal(known.buffs[0].origin, 'snapshot')
  assert.equal(known.buffs[0].ranges.length, 1)
  assert.equal(known.uses.length, 0)
  const actor = run('10 ' + snapshot('')).actors[0]
  actor.flaskAtPull = { spell: flask, origin: 'aura', seen: -10, until: 7190, caster: 'Player-2' }
  assert.deepEqual(openingBoosts(actor), [])
})

test('开怪标记与快照夹在新光环和成功施放之间，跨边界配对不重算也不提前过期', () => {
  for (const hasAura of [true, false]) {
    const [f, next] = read([
      drink(10),
      applied(10.001),
      ...Array.from({ length: 11 }, (_, i) => (i + 1) * 600 + ' MAP_CHANGE,1'),
      ...(hasAura ? [applied(7209)] : []),
      '7209 ' + start,
      '7209 ' + snapshot('Player-1,1293741,1'),
      drink(7209),
      '7229 ' + stop,
      '7231 ' + start,
      '7231 ' + snapshot(''),
      '7251 ' + stop,
    ])
    const [member] = teamSupplies(f)
    assert.equal(member.buffs[0].duration, hasAura ? 20 : 1)
    assert.deepEqual(
      member.uses.map((u) => [u.t, u.evidence]),
      [
        [-7199, 'prep'],
        [0, 'cast'],
      ],
    )
    assert.equal(openingCount(teamSupplies(next), 'flask'), hasAura ? 1 : 0)
    assert.equal(teamSupplies(next)[0].uses.length, 0)
    assert.doesNotMatch(JSON.stringify([f, next]), /activation/)
  }
})
test('团本里没人带着世界增益时不列这一类，地下城和确有记录的团本照常列出', () => {
  const kinds = (size: number, buffs: string) => {
    const [f] = read([
      '10 ENCOUNTER_START,9001,"Opponent",1,' + size + ',1',
      '10 ' + snapshot(buffs),
      '30 ' + stop,
    ])
    return kindsOf(f, teamSupplies(f))
  }
  assert.deepEqual(kinds(20, ''), ['flask', 'elixir', 'food', 'team'])
  assert.ok(kinds(5, '').includes('world'))
  assert.ok(kinds(20, 'Player-1,22888,1').includes('world'))
})
