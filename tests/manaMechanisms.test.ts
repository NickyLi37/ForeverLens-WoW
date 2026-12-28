import assert from 'node:assert/strict'
import test from 'node:test'
import { roster } from '../src/analysis.ts'
import { briefData } from '../src/brief.ts'
import { evidence, tips } from '../src/evidence.ts'
import { castFigures, castTimeline } from '../src/castTimeline.ts'
import { eventTable, findEvents, receivedMana } from '../src/finder.ts'
import { preferences } from '../src/locale.ts'
import { manaGear, manaGearName, manaName, manaReport, manaTable, manaTransfer, spiritBaseline, usesMana } from '../src/mana.ts'
import { manaKind, setMp5, setProcs } from '../src/manaCatalog.ts'
import { manaUses } from '../src/manaCurve.ts'
import { evidenceDetail, evidenceName, evidenceStatus, procSets } from '../src/manaEvidence.ts'
import { gearSet } from '../src/lootDetails.ts'
import { talentPreview } from '../src/gearPreview.ts'
import data from '../src/gear/items.json' with { type: 'json' }
import type { Actor, Fight, LogEvent, ManaGain } from '../src/model.ts'

const self = 'Player-1-001', friend = 'Player-1-002'
const player = (spec: number, id = self): Actor => ({
  id, spec, name: id === self ? 'Personal-Example' : 'Other-Example', kind: 'player', samples: [],
})
function battle(actor: Actor, mana: ManaGain[] = [], events: LogEvent[] = []): Fight {
  return {
    id: 'x', file: '', zone: '', encounter: 1, name: 'Test', started: '2026-12-12T12:00:00.000',
    duration: 60, difficulty: 1, size: 5, result: 'kill', advanced: true,
    actors: [actor, player(1486, friend)], recorder: actor.id, events, mana,
  }
}
const gain = (spellId: number, amount = 200, t = 1, more: Partial<ManaGain> = {}): ManaGain =>
  ({ t, spellId, spell: 'Raw', src: self, dst: self, amount, waste: 0, ...more })
const buff = (spellId: number, t: number, end = false, more: Partial<LogEvent> = {}): LogEvent =>
  ({ t, spellId, spell: 'Raw', src: self, dst: self, kind: end ? 'remove' : 'buff', aura: 'buff', ...more })
function wear(a: Actor, set: number, count: number) {
  const ids = data.items.filter((r) => r[7] === set).map((r) => Number(r[0])).slice(0, count)
  assert.equal(ids.length, count)
  a.gear ??= Array.from({ length: 19 }, () => ({ id: 0, ilvl: 0 }))
  for (const id of ids) {
    const slot = a.gear.findIndex((g, i) => !g.id && i !== 3 && i !== 18)
    a.gear[slot] = { id, ilvl: 60 }
  }
}
const stats = { strength: 0, agility: 0, stamina: 0, intellect: 100, spirit: 250, armor: 0 }

test('本地问答按受益人与时间范围核对回蓝，隐去角色名，不把全场增益归给局部筛选', () => {
  const actor = player(1487)
  actor.talents = [{ node: 105855, rank: 1 }]
  wear(actor, 1675, 4)
  const f = battle(actor, [
    gain(17531, 1520, 2, { waste: 80 }), gain(450554, 0, 3, { waste: 200 }),
    gain(25894, 36, 6, { src: friend, periodic: true }), gain(17531, 100, 8, { dst: friend, src: friend }),
  ], [buff(1299796, 1), buff(1299796, 11, true)])
  const question = '我的回蓝来源有哪些，实收和溢出各多少？'
  const result = tips(f, {}, question)
  assert.match(result, /3 次 · 有效回蓝 1,556 · 溢出 280/)
  assert.match(result, /坚贞 4 件[^]*洞察 · 10 秒[^]*圣光连祷 1\/2 · 未见对应回蓝事件/)
  assert.doesNotMatch(result, /Personal|Other|Player-/)
  const report = evidence(f, { kind: 'mana', dst: self, from: 4 }, question, true)
  assert.match(report.report, /1 次 · 有效回蓝 36 · 溢出 0[^]*强效智慧祝福/)
  assert.doesNotMatch(report.report, /洞察|圣光连祷|药水/)
  assert.doesNotMatch(report.preview, /Personal-Example|Other-Example|Player-1-/)
  assert.match(tips(f, { kind: 'buff', dst: self }, question), /查看全部回蓝/)
  assert.match(tips({ ...f, recorder: undefined }, {}, question), /无法确定记录者/)
})

test('玩家反馈路径：单看本人的增益能看到洞察，按受益人可查药水、圣光连祷、四件套和他人回蓝', () => {
  const a = player(1487)
  wear(a, 1675, 4)
  a.talents = [{ node: 105855, rank: 2 }, { node: 105843, rank: 3 }]
  a.gear![15] = { id: 11932, ilvl: 60, enchant: 8216 }
  const f = battle(a, [
    gain(17531, 1350, 2, { spell: '恢复法力' }), gain(1317007, 10, 3),
    gain(450554, 0, 4, { waste: 200 }), gain(450554, 200, 4),
    gain(25894, 36, 5, { src: friend, periodic: true }),
  ], [buff(1299796, 1), buff(1299796, 11, true)])
  const r = roster(f, true)
  const actual = findEvents(f, r, receivedMana(self))
  assert.deepEqual(findEvents(f, r, { kind: 'buff', src: self, dst: self, who: self }).map((e) => e.spellId), [1299796])
  assert.deepEqual(findEvents(f, r, { kind: 'buff', spell: '8216' }).map((e) => e.spellId), [1299796])
  assert.deepEqual(findEvents(f, r, { kind: 'buff', free: '1248758' }).map((e) => e.spellId), [1299796])
  assert.deepEqual(findEvents(f, r, { kind: 'buff', free: '洞察附魔' }).map((e) => e.spellId), [1299796])
  assert.equal(findEvents(f, r, { kind: 'buff', free: '#8216' }).length, 0)
  assert.deepEqual(actual.map((e) => e.spellId), [17531, 1317007, 450554, 450554, 25894])
  for (const [id, aliases] of [
    [17531, ['特效法力药水', '極效法力藥水', '蓝药', '恢复法力', 'Major Mana Potion', '13444']],
    [1317007, ['1317006', '#1317007', '圣光连祷', '聖光連禱', 'Litany of Light']],
    [450554, ['坚贞', '坚贞4件套', '坚贞四件套', '四件套', '刹那洞见', '450576', '善潔法衣', '4pc', '牧师4件套']],
  ] as const) for (const alias of aliases) {
    for (const key of ['spell', 'free'])
      assert.deepEqual(findEvents(f, r, { ...receivedMana(self), [key]: alias }),
        actual.filter((e) => e.spellId === id), key + ' ' + alias)
  }
  assert.equal(findEvents(f, r, { kind: 'mana', spell: '#1317006' }).length, 0)
  assert.equal(findEvents(f, r, { kind: 'mana', free: '法力药水 圣光连祷' }).length, 0)
  assert.equal(findEvents(f, r, { kind: 'mana', mode: 'dot' }).length, 1)
  assert.deepEqual(eventTable(actual, r)[1].slice(4, 6), ['特效法力药水', 17531])
  assert.equal(eventTable(actual, r)[0][8], '溢出')
  assert.equal(actual[0].spell, '恢复法力')
  const report = manaReport(f), [m] = report.members
  assert.deepEqual([report.amount, report.waste], [1596, 200])
  assert.equal(m.sources.find((s) => s.id === 450554)?.events.length, 2)
  const litany = m.sources.find((s) => s.id === 1317007)!
  assert.equal(litany.talent?.rank, 2)
  assert.match(talentPreview(litany.talent!).lines![0].text, /10%/)
  assert.equal(m.gear.find((g) => g.set)?.mp5, 8)
  assert.equal(manaGearName(m.gear.find((g) => g.set)!, false), '坚贞 3 件')
  assert.equal(m.mechanisms.some((e) => [1317007, 450554, 1299796].includes(e.id!)), false)
  const list = castTimeline(f, self), sum = castFigures(f, list, 0, f.duration)
  assert.deepEqual([sum.gains, sum.mana, sum.waste, sum.done], [5, 1596, 200, 0])
  assert.deepEqual(manaUses(m, 8000, 0, true).map((e) => e.spellId), actual.map((e) => e.spellId))
  assert.equal(list.spans.find((s) => s.periodic)?.src, friend)
  const table = manaTable(r, report)
  assert.equal(table.find((v) => v[1] === 17531)?.[18], '13444')
  assert.equal(table.find((v) => v[1] === 450554)?.[18], '450576 / 1675')
  assert.equal(table.find((v) => v[1] === 450554)?.[21], 1)
  assert.equal(table.find((v) => v[1] === 1317007)?.[22], 2)
  assert.equal(table.slice(1).reduce((total, row) => total + Number(row[4] || 0), 0), report.amount)
  assert.ok(table.every((row) => row.length === table[0].length))
  assert.doesNotMatch(JSON.stringify(table), /Personal|Other-Example|Player-1-/)
})

test('开战条件已满足却无触发时保留证据，不凭装备、法力上限、天赋或使用动作记账', () => {
  const a = player(1487)
  wear(a, 1675, 4)
  a.gear![15] = { id: 11932, ilvl: 60, enchant: 8216 }
  a.talents = [{ node: 105855, rank: 1 }, { node: 105843, rank: 3 }]
  const f = battle(a, [], [buff(17531, 9, false, { kind: 'cast' })])
  const report = manaReport(f), [m] = report.members
  const fact = (id: number) => m.mechanisms.find((e) => e.id === id)!
  assert.equal(evidenceName(fact(1317007)), '圣光连祷 1/2')
  assert.equal(evidenceStatus(fact(1317007)), '未见对应回蓝事件')
  assert.match(evidenceDetail(fact(450554)), /5%.*200/)
  assert.equal(evidenceName(fact(1299796)), '附魔 · 洞察')
  assert.deepEqual(fact(17531).times, [9])
  assert.deepEqual([report.sources, report.amount, report.waste, m.buffs], [[], 0, 0, []])
  assert.ok(usesMana(f, a))
  assert.equal(manaTransfer(f, roster(f, true), report), undefined)
  assert.ok(briefData(f, [f], false, false, true, false).mana.rows[0].mechanisms.some((e) => e.name === '坚贞 4 件'))
  a.talents[0].rank = 0
  assert.equal(manaReport(f).members[0].mechanisms.some((e) => e.id === 1317007), false)
  assert.equal(manaReport({ ...f, mana: undefined }).members.length, 0)
  assert.equal(manaReport(battle(player(1487))).members.length, 0)
})

test('逐套核对触发和固定回蓝门槛，重复物品与多个共享来源不猜具体套装', () => {
  for (const { set, pieces, gain: id } of setProcs) {
    const a = player(1487)
    wear(a, set, pieces - 1)
    assert.deepEqual(procSets(id, a), [])
    a.gear![12] = a.gear![0]
    assert.deepEqual(procSets(id, a), [])
    const b = player(1487)
    wear(b, set, pieces)
    assert.equal(procSets(id, b)[0].id, set)
    assert.ok(manaReport(battle(b)).members[0].mechanisms.some((e) => e.id === id))
    assert.equal(manaReport(battle(b, [gain(id)])).members[0].mechanisms.some((e) => e.id === id), false)
  }
  for (const { set, pieces, mp5 } of setMp5) {
    const a = player(1484), b = player(1484)
    wear(a, set, pieces - 1)
    wear(b, set, pieces)
    assert.ok(gearSet(set).bonuses.some(([n, zh]) => n === pieces && zh.includes(mp5 + '点法力')))
    assert.equal(manaGear(a).some((g) => g.set), false)
    assert.equal(manaGear(b).find((g) => g.set)?.mp5, mp5)
  }
  const d = player(1484)
  wear(d, 1667, 4)
  assert.equal(manaName({ id: 450554, name: '' }, d), '刹那洞见')
  assert.equal(manaName({ id: 27782, name: '' }, d), '自然的慷慨 · 狂野之心 4 件')
  const both = player(1482)
  wear(both, 1675, 4)
  wear(both, 1671, 4)
  assert.equal(manaName({ id: 450554, name: '' }, both), '刹那洞见')
  const f = battle(both, [gain(450554)])
  assert.equal(findEvents(f, roster(f, true), { spell: '坚贞' }).length, 0)
})

test('七个用蓝职业都保留自身、外部、周期和未知效果，法力职业以外的纯团队增益不进榜', () => {
  for (const [spec, node, id] of [
    [1482, 105811, 29442], [1482, 105785, 29077], [1486, 105329, 1310908], [1486, 110874, 1310925],
    [1486, 105701, 1311077], [1487, 105855, 1317007], [1489, 104732, 408511],
  ]) {
    const a = player(spec)
    a.talents = [{ node, rank: 1 }]
    const [m] = manaReport(battle(a, [gain(id, 12)])).members
    assert.equal(m.sources[0].talent?.node, node)
    assert.equal(manaKind(id), 'talent')
    assert.equal(manaReport(battle(a)).members[0].mechanisms[0].state, 'available')
  }
  for (const [spec, node, id] of [
    [1485, 104999, 1242512], [1485, 104983, 1242688], [1487, 105833, 15271],
    [1487, 105823, 1326168], [1489, 104742, 1238931], [1490, 105922, 1242853],
  ]) {
    const a = player(spec)
    a.talents = [{ node, rank: 1 }]
    const [m] = manaReport(battle(a, [], [buff(id, 2), buff(id, 9, true)])).members
    assert.deepEqual([m.buffs[0].talent?.node, m.buffs[0].seconds, m.amount], [node, 7, 0])
  }
  for (const spec of [1482, 1484, 1485, 1486, 1487, 1489, 1490]) {
    const a = player(spec)
    const f = battle(a, [gain(10494, 12, 3, { src: 'Totem', periodic: true }),
      gain(777777, 3, 4, { spell: 'Unlisted mana' }), gain(1317007, 80, 5, { dst: 'Npc' })])
    const report = manaReport(f)
    assert.equal(report.amount, 15)
    assert.equal(manaName(report.sources[1]), 'Unlisted mana')
    assert.deepEqual(findEvents(f, roster(f, false), { kind: 'mana', spell: '法力之泉图腾' }).map((e) => e.spellId), [10494])
    assert.equal(findEvents(f, roster(f, false), receivedMana()).length, 2)
  }
  for (const spec of [1488, 1491]) {
    const a = player(spec)
    a.opening = [{ spell: 25894, stacks: 1 }]
    assert.equal(manaReport(battle(a, [], [buff(16599, 5)])).members.length, 0)
    assert.equal(manaReport(battle(a, [gain(777777, 5)])).amount, 5)
  }
})

test('洞察以 10 秒为上限，刷新按最后一次续期，层数变化不算触发。重叠、快照污染和同名实收不重复估算', () => {
  const a = player(1482)
  a.attributes = stats
  a.opening = [{ spell: 22783, stacks: 1 }]
  assert.deepEqual(spiritBaseline(a), { spirit: 250, pct: 50, casting: 93.8, idle: 187.5 })
  const id = 1299796
  const active = [buff(id, 3), buff(id, 13, true)]
  const row = (events: LogEvent[], mana: ManaGain[] = []) => manaReport(battle(a, mana, events)).members[0]
  assert.deepEqual(row(active).buffs[0].estimate, [156, 313])
  assert.equal(row(active).amount, 0)
  assert.equal(row(active, [gain(id, 20, 5)]).buffs[0].estimate, undefined)
  const [cut] = row([buff(id, 2), buff(id, 3, false, { extra: '刷新' }),
    buff(id, 4, false, { extra: '2 层', stackDown: true })]).buffs
  assert.deepEqual([cut.triggers, cut.seconds, cut.incomplete, cut.estimate], [2, 11, true, undefined])
  const [partial] = row([buff(id, 30, false, { extra: '刷新' })]).buffs
  assert.deepEqual([partial.triggers, partial.spans[0].first, partial.spans[0].last], [1, 20, 40])
  const [gap] = row([buff(id, 1), buff(id, 32, false, { extra: '刷新' }), buff(id, 42, true)]).buffs
  assert.deepEqual(gap.spans.map((s) => [s.first, s.last, s.cut]), [[1, 11, true], [32, 42, true]])
  assert.deepEqual([gap.triggers, gap.seconds, gap.estimate], [2, 20, undefined])
  const overlap = row([active[0], buff(29166, 6), active[1], buff(29166, 26, true)])
  assert.ok(overlap.buffs.every((b) => !b.estimate))
  a.opening.push({ spell: id, stacks: 1 })
  assert.equal(row(active).buffs[0].estimate, undefined)
  assert.equal(row([]).mechanisms.find((e) => e.id === id)?.state, 'opening')
  a.opening.pop()
  a.talents = [{ node: 105803, rank: 3 }]
  assert.equal(spiritBaseline(a)?.pct, 100)
})

test('节能、额外药效和按地形生效的装备有证据无实收，生命分流使用与入账去重', () => {
  const a = player(1482)
  a.gear = [{ id: 13503, ilvl: 60 }, { id: 271903, ilvl: 60 }]
  a.talents = [{ node: 105810, rank: 5 }]
  const [m] = manaReport(battle(a, [], [buff(12536, 1), buff(12536, 1), buff(12536, 4)])).members
  assert.deepEqual(m.mechanisms.find((e) => e.id === 12536)?.times, [1, 4])
  assert.match(evidenceDetail(m.mechanisms.find((e) => e.gear === 13503)!), /20%/)
  assert.match(evidenceDetail(m.mechanisms.find((e) => e.gear === 271903)!), /额外/)
  assert.equal(m.gear.find((g) => g.id === 271903)?.mp5, 5)
  assert.equal(m.amount, 0)
  const w = player(1490)
  w.talents = [{ node: 105921, rank: 2 }]
  const f = battle(w, [gain(31818, 991, 5.01)], [buff(11689, 5, false, { kind: 'cast' }), buff(11689, 15, false, { kind: 'cast' })])
  const [tap] = manaReport(f).members
  assert.equal(tap.amount, 991)
  assert.deepEqual(tap.mechanisms.find((e) => e.id === 31818)?.times, [15])
  assert.equal(findEvents(f, roster(f, true), { kind: 'mana', spell: '11689' }).length, 1)
  preferences('en', false)
  try {
    assert.equal(manaName(tap.sources[0]), 'Life Tap')
    assert.equal(evidenceName(tap.mechanisms[0]), 'Improved Life Tap 2/2')
    preferences('zh-TW', false)
    assert.equal(manaName({ id: 1317007, name: '' }), '聖光連禱')
  } finally { preferences('zh-CN', false) }
})

test('增益来源、条件天赋、装备节能和被动加成不冒充自身触发', () => {
  const priest = player(1487)
  priest.talents = [{ node: 105823, rank: 1 }, { node: 105854, rank: 1 }]
  priest.gear = [{ id: 11832, ilvl: 60 }]
  const [m] = manaReport(battle(priest, [], [
    buff(1326168, 1, false, { src: friend }), buff(15646, 5), buff(1326168, 11, true, { src: friend }),
  ])).members
  assert.equal(m.buffs[0].talent, undefined)
  assert.equal(m.mechanisms.find((e) => e.id === 1326168)?.state, 'conditional')
  assert.equal(m.mechanisms.find((e) => e.id === 27827)?.state, 'saving')
  assert.deepEqual(m.mechanisms.filter((e) => e.id === 15646).map((e) => [e.gear, e.times]), [[11832, [5]]])
  for (const [spec, node] of [[1489, 104728], [1490, 105900]]) {
    const a = player(spec)
    a.talents = [{ node, rank: 1 }]
    const [row] = manaReport(battle(a)).members
    assert.equal(row.mechanisms[0].state, 'conditional')
    assert.equal(row.amount, 0)
  }
})

test('不同等级的魔血药剂和百分比药剂显示开战证据，不叠加到装备固定回复或日志实收', () => {
  for (const [spell, detail] of [[1250942, '3 点'], [1250944, '6 点'], [24363, '12 点'], [1250948, '20 点'], [1328032, '30%']] as const) {
    const a = player(1487)
    a.opening = [{ spell, stacks: 1 }]
    const [m] = manaReport(battle(a)).members
    const [e] = m.mechanisms
    assert.equal(e.state, 'opening')
    assert.equal(e.kind, 'item')
    assert.ok(evidenceDetail(e).includes(detail))
    assert.deepEqual([m.gear.length, m.sources.length, m.amount], [0, 0, 0])
  }
})
