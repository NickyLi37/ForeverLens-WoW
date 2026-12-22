import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { parseLog } from '../src/parser.ts'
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
  assert.equal(deaths[0].loggedAt, 16.01)
  assert.equal(f.events.find((e) => e.spell === '心碎')?.extra, '即死')
  assert.equal(summarize(f).total.taken, 110)
})
