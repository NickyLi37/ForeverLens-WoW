import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createParser, parseLog } from '../src/parser.ts'
import { summarize, roster } from '../src/analysis.ts'

const vacant = '0000000000000000,nil,0,0'
const member = 'Player-1,"角色甲",0x514,0'
const npc = (id: number, name = '测试单位', kind = 'Creature') =>
  kind + '-0-1-2981-9-' + id + '-AA,"' + name + '",0xa48,0'

function fixture(rows: [string, string][], encounter = 3346, name = '测试首领') {
  const start: [string, string][] = [
    ['00.000', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'],
    ['00.001', 'ZONE_CHANGE,2981,"海加尔峰",242'],
    ['00.002', 'WORLD_MARKER_PLACED,2981,1,25.2,33.4'],
    ['01.000', `ENCOUNTER_START,${encounter},"${name}",242,20,2981`],
  ]
  const text = start
    .concat(rows)
    .map(([t, event]) => '12/01/2026 00:00:' + t + '8  ' + event)
    .join('\n')
  return parseLog(text, 'generated.txt')
}

function info(spec: number) {
  return [
    'COMBATANT_INFO',
    'Player-1',
    0,
    50,
    30,
    140,
    280,
    210,
    ...Array(16).fill(0),
    3333,
    spec,
    '[(7,12,2)],(0,0,0,0),[(100,61,(123,0,0),(),()),(0,0,(),(),())],[],1,0,0,0',
  ].join(',')
}
const end = 'ENCOUNTER_END,3346,"测试首领",242,20,1,30000'
function hit(src: string, dst: string, value: number, excess = -1) {
  return `SPELL_DAMAGE,${src},${dst},333,"技能",4,${value},${value},${excess},4,0,0,0,nil,nil,nil,ST`
}

test('同一地图切换子区域保留首领战，追踪开战前及中途移动、移除的世界标记', () => {
  const log = fixture([
    ['01.001', info(1487)],
    ['02.000', 'ZONE_CHANGE,2981,"根源尖塔",242'],
    ['03.000', 'WORLD_MARKER_PLACED,2981,1,14.2,51.3'],
    ['04.000', 'WORLD_MARKER_REMOVED,1'],
    ['05.000', 'WORLD_MARKER_PLACED,2981,4,32,21'],
    ['21.000', hit(member, npc(250077), 100)],
    ['31.000', end],
  ])
  assert.deepEqual(log.warnings, [])
  assert.equal(log.fights.length, 1)
  const f = log.fights[0]
  assert.equal(f.zone, '海加尔峰')
  assert.equal(f.mapId, 2981)
  assert.equal(f.duration, 30)
  assert.equal(f.result, 'kill')
  assert.deepEqual(f.markers, [
    { icon: 1, x: 25.2, y: 33.4, t: 0, end: 2 },
    { icon: 1, x: 14.2, y: 51.3, t: 2, end: 3 },
    { icon: 4, x: 32, y: 21, t: 4 },
  ])
  const a = roster(f, false).team[0]
  assert.equal(a.spec, 1487)
  assert.deepEqual(a.attributes, {
    strength: 50,
    agility: 30,
    stamina: 140,
    intellect: 280,
    spirit: 210,
    armor: 3333,
  })
  assert.deepEqual(a.gear, [
    { id: 100, ilvl: 61, enchant: 123 },
    { id: 0, ilvl: 0 },
  ])
})

test('区分同名分身与多单位首领，包含载具类型及战斗结束后结算的最后一击', () => {
  const pair = fixture(
    [
      ['02.000', hit(member, npc(257638, '单位甲'), 100)],
      ['04.000', hit(member, npc(250071, '单位乙', 'Vehicle'), 90)],
      ['31.000', 'ENCOUNTER_END,3340,"组合",242,20,1,30000'],
      ['31.002', hit(member, npc(250071, '单位乙', 'Vehicle'), 55, 30)],
    ],
    3340,
    '组合',
  ).fights[0]
  assert.equal(pair.actors.filter((a) => a.kind === 'boss').length, 2)
  assert.equal(summarize(pair).total.damage, 215)
  const priest = fixture(
    [
      ['02.000', hit(member, npc(249787, '阿娜拉'), 150)],
      ['02.050', hit(npc(265464, '阿娜拉'), member, 100)],
      ['31.000', 'ENCOUNTER_END,3341,"月蚀女祭司",242,20,1,30000'],
    ],
    3341,
    '月蚀女祭司',
  ).fights[0]
  assert.equal(priest.actors.find((a) => a.id.includes('-249787-'))?.kind, 'boss')
  assert.equal(priest.actors.find((a) => a.id.includes('-265464-'))?.kind, 'enemy')
})

test('敌对机制怪即使带有玩家归属也计入攻击目标，友方召唤物仍归到主人', () => {
  const add = npc(256819, '破碎之魂')
  const pet = npc(7402, '图腾').replace('0xa48', '0x2114')
  const boss = npc(250077)
  const f = fixture([
    ['01.001', info(1485)],
    ['02.000', `SPELL_SUMMON,${member},${add},7,"出现",4`],
    ['02.020', `SPELL_SUMMON,${member},${pet},8,"召唤",4`],
    ['03.000', hit(member, add, 120)],
    ['04.000', hit(pet, boss, 17)],
    ['05.000', hit(add, member, 20)],
    ['31.000', end],
  ]).fights[0]
  assert.equal(f.actors.find((a) => a.id.includes('-256819-'))?.owner, undefined)
  assert.equal(f.actors.find((a) => a.id.includes('-7402-'))?.owner, 'Player-1')
  assert.deepEqual(summarize(f).rows.get('Player-1'), { damage: 137, taken: 20, heal: 0 })
})

test('猎人假死不计作阵亡，打断与驱散保留目标技能编号', () => {
  const boss = npc(250077)
  const f = fixture([
    ['01.001', info(1485)],
    ['02.000', `UNIT_DIED,${vacant},${member},1`],
    ['03.000', `SPELL_INTERRUPT,${member},${boss},12,"打断术",1,123,"敌方技能",4`],
    ['04.000', `SPELL_DISPEL,${member},${member},14,"驱散术",2,321,"敌方光环",4,DEBUFF`],
    ['31.000', end],
  ]).fights[0]
  const r = roster(f, false)
  assert.equal(r.deaths.length, 0)
  assert.deepEqual(
    r.tools.map((e) => [e.extraId, e.extra]),
    [
      [123, '敌方技能'],
      [321, '敌方光环'],
    ],
  )
  assert.equal(r.tools[1].aura, 'debuff')
})

test('牧师死亡延迟依据归零或即死定位，合并重复通知并保留复活后的再次阵亡', () => {
  const boss = npc(250077)
  const direct = `SPELL_INSTAKILL,${boss},${member},30,"心碎",1,0`
  const death = `UNIT_DIED,${vacant},${member},0`
  const lethal = hit(boss, member, 200, 90).replace(
    '"技能",4,',
    '"技能",4,Player-1,0000000000000000,0,1000,0,0,0,0,0,0,0,20,100,0,45,30,0,0,60,',
  )
  const f = fixture([
    ['01.001', info(1487)],
    ['02.000', direct],
    ['17.010', death],
    ['18.000', `SPELL_RESURRECT,Player-2,"队友",0x514,0,${member},88,"战复",2`],
    ['19.000', lethal],
    ['19.030', death],
    ['34.010', death],
    ['36.000', end],
  ]).fights[0]
  const deaths = roster(f, false).deaths
  assert.deepEqual(
    deaths.map((e) => e.t),
    [1, 18.03],
  )
  // The second mark of a death is the end of the spirit.
  assert.deepEqual(deaths.map((e) => e.loggedAt), [16.01, 33.01])
  assert.equal(f.events.find((e) => e.spell === '心碎')?.extra, '即死')
  assert.equal(summarize(f).total.taken, 110)
})

test('神牧迟到死亡只回填战内致命时刻，窗口从该次命中起算，战斗时长和后续小怪不受影响', () => {
  const boss = npc(250077)
  const death = `UNIT_DIED,${vacant},${member},0`
  const dead = `SPELL_INSTAKILL,${boss},${member},30,"心碎",1,0`
  const rescue = `SPELL_RESURRECT,Player-2,"队友",0x514,0,${member},88,"战复",2`
  const wipe = end.replace(',1,30000', ',0,30000')
  const cases: [string, string][] = [['01.001', info(1487)], ['26.000', dead], ['31.000', wipe]]
  const deaths = (rows: [string, string][]) =>
    fixture(rows).fights[0].events.filter((e) => e.kind === 'death')
  assert.deepEqual(deaths([...cases, ['41.500', death], ['41.501', death]]).map(
    (e) => [e.t, e.loggedAt]), [[25, 40.5]])
  assert.deepEqual(deaths([...cases, ['41.501', death]]), [])
  for (const stop of [
    rescue, 'ENCOUNTER_START,9999,"下一场",242,20,2981',
    'ZONE_CHANGE,1,"野外",0', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,PROJECT_ID,18',
  ]) assert.deepEqual(deaths([...cases, ['32.000', stop], ['39.000', death]]), [], stop)
  assert.deepEqual(deaths([...cases, ['33.000', death.replace('Player-1', 'Player-2')]]), [])
  assert.deepEqual(deaths([['01.001', info(1485)], ...cases.slice(1), ['39.000', death]]), [])
  assert.deepEqual(deaths([cases[0], ['26.000', hit(boss, member, 90)], cases[2], ['39.000', death]]), [])
  assert.deepEqual(deaths([...cases.slice(0, 2), ['27.000', rescue], cases[2], ['39.000', death]]), [])
  assert.equal(deaths([...cases.slice(0, 2), ['27.000', death], cases[2], ['39.000', death]]).length, 1)
  const trash = hit(member, npc(8888, '小怪'), 50)
  const [f, pack] = fixture([
    cases[0], ['26.000', hit(boss, member, 400, 120)], ['31.000', end],
    ['31.200', hit(member, boss, 50)],
    ['31.400', `SPELL_HEAL,${member},${member},22,"恢复",2,100,100,0,0,nil`],
    ['32.000', trash], ['33.000', trash], ['34.000', death], ['35.000', trash], ['38.000', trash],
  ]).fights
  assert.equal(f.duration, 30)
  assert.deepEqual(f.events.map((e) => [e.kind, e.t, e.loggedAt]), [
    ['damage', 25, undefined], ['death', 25, 33],
  ])
  assert.equal(pack.result, 'pack')
  assert.equal(pack.events.some((e) => e.kind === 'death'), false)
})

test('团灭结束后三秒内才写入的阵亡，补在这一场的最后一刻，其他数据不动', () => {
  const boss = npc(250077, '测试首领')
  const dead = (n: number) => `UNIT_DIED,${vacant},Player-${n},"角色${n}",0x514,0,0`
  const seen = (n: number): [string, string] => ['01.001', info(1485).replace('Player-1', 'Player-' + n)]
  const wipe = end.replace(',1,30000', ',0,30000')
  const raised = `SPELL_RESURRECT,Player-1,"角色1",0x514,0,Player-2,"角色2",0x514,0,88,"战复",2`
  // The second member lies dead when the pull ends, the others still stand.
  const pull: [string, string][] = [
    ...[1, 2, 3].map(seen), ['20.000', hit(boss, member, 90)], ['25.000', dead(2)], ['31.000', wipe],
  ]
  const fights = (...rows: [string, string][]) => fixture([...pull, ...rows]).fights
  const deaths = (...rows: [string, string][]) =>
    fights(...rows)[0].events.flatMap((e) => (e.kind === 'death' ? [[e.dst, e.t, e.loggedAt]] : []))
  const before = ['Player-2', 24, undefined]
  assert.deepEqual(deaths(['31.001', dead(1)], ['34.000', dead(3)]), [
    before, ['Player-1', 30, 30.001], ['Player-3', 30, 33],
  ])
  assert.deepEqual(deaths(['31.423', dead(1)], ['31.600', dead(1)]), [before, ['Player-1', 30, 30.423]])
  // Too late, not of this group, dead already, or after the next pull has begun.
  assert.deepEqual(deaths(['34.001', dead(1)]), [before])
  assert.deepEqual(deaths(['31.500', dead(4)]), [before])
  assert.deepEqual(deaths(['31.500', dead(2)]), [before])
  assert.deepEqual(deaths(['31.500', raised], ['33.000', dead(2)]), [before])
  for (const stop of [
    'ENCOUNTER_START,9999,"下一场",242,20,2981',
    'ZONE_CHANGE,1,"野外",0', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,PROJECT_ID,18',
  ]) assert.deepEqual(deaths(['31.500', stop], ['32.000', dead(1)]), [before], stop)
  const killed = fixture([...pull.slice(0, -1), ['31.000', end], ['31.400', dead(1)]]).fights[0]
  assert.deepEqual(killed.events.filter((e) => e.kind === 'death').map((e) => e.dst), ['Player-2'])
  // What the boss does to the last of them is no part of the pull, and the death is not counted
  // a second time in the trash that follows.
  const trash = hit(member, npc(8888, '小怪'), 50)
  const [f, pack] = fights(
    ['31.200', hit(boss, member, 400, 120)], ['31.423', dead(1)],
    ['32.000', trash], ['33.000', trash], ['35.000', trash], ['38.000', trash],
  )
  const [plain] = fights()
  assert.deepEqual([f.duration, f.actors], [plain.duration, plain.actors])
  assert.deepEqual(f.events.filter((e) => e.loggedAt == null), plain.events)
  assert.deepEqual(roster(f, false).deaths.map((e) => e.dst), ['Player-2', 'Player-1'])
  assert.equal(pack.result, 'pack')
  assert.equal(pack.events.some((e) => e.kind === 'death'), false)
})

test('团灭战报已显示后才写入的阵亡补进同一场，不会二次弹窗', () => {
  const announced: string[] = []
  const parser = createParser('generated.txt', (id) => announced.push(id))
  const line = (t: string, event: string) => parser.push('12/01/2026 00:00:' + t + '8  ' + event)
  const dead = `UNIT_DIED,${vacant},${member},0`
  line('00.000', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,PROJECT_ID,18')
  line('01.000', 'ENCOUNTER_START,3346,"测试首领",242,20,2981')
  line('01.001', info(1485))
  line('26.000', hit(npc(250077), member, 90))
  line('31.000', end.replace(',1,30000', ',0,30000'))
  assert.equal(parser.progress().pending, 1)
  const [before] = parser.drain(2000).fights
  assert.deepEqual([before.result, before.events.length, parser.progress().pending], ['wipe', 1, 0])
  line('33.250', dead)
  assert.equal(parser.progress().pending, 1)
  const [after] = parser.drain().fights
  assert.deepEqual([after.id, after.duration, after.events.length, before.events.length], [before.id, 30, 2, 1])
  assert.deepEqual(announced, [before.id])
  // Nothing more comes for it, and no copy is left behind.
  line('34.500', dead)
  assert.deepEqual(parser.finish().fights, [])
})

test('战报已显示后再收到神牧死亡，沿用同一战斗 ID，旧快照不变且不会二次弹窗', () => {
  const announced: string[] = []
  const parser = createParser('generated.txt', (id) => announced.push(id))
  const line = (t: string, event: string) => parser.push('12/01/2026 00:00:' + t + '8  ' + event)
  line('00.000', 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,PROJECT_ID,18')
  line('01.000', 'ENCOUNTER_START,3346,"测试首领",242,20,2981')
  line('01.001', info(1487))
  line('26.000', `SPELL_INSTAKILL,${npc(250077)},${member},30,"心碎",1,0`)
  line('31.000', end.replace(',1,30000', ',0,30000'))
  const [before] = parser.drain(2000).fights
  assert.equal(before.result, 'wipe')
  assert.deepEqual(parser.drain(4000).fights, [])
  line('39.000', `UNIT_DIED,${vacant},${member},0`)
  const [after] = parser.drain().fights
  assert.deepEqual(announced, [before.id])
  assert.equal(after.id, before.id)
  assert.equal(before.events.length, 1)
  assert.equal(after.events.length, 2)
  assert.deepEqual(parser.finish().fights, [])
})
