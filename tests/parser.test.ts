import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLog } from '../src/parser.ts'

// Small synthetic v22 fragments. Keep production names, GUIDs and files out of the repository.
const member = 'Player-1,"队员,甲",0x511,0'
const foe = 'Creature-1,"对手",0xa48,0'
const nobody = '0000000000000000,nil,0,0'
const start = 'ENCOUNTER_START,9001,"对手",1,5,1'
const kill = 'ENCOUNTER_END,9001,"对手",1,5,1,10000'
const info = 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'
const header = ['00.0008 ' + info, '00.0008 ZONE_CHANGE,1,"训练场",1']
const hit = 'SPELL_DAMAGE,' + member + ',' + foe + ',1,"法术",4,80,110,-1,4,0,0,10,1,nil,nil,ST'
const swing = 'SWING_DAMAGE,' + member + ',' + foe + ',100,101,-1,1,0,0,0,nil,nil,nil'
const landed = swing.replace('SWING_DAMAGE', 'SWING_DAMAGE_LANDED')
function parse(rows: string[]) {
  const log = [...header, ...rows]
    .map((row) => '12/1/2026 08:00:' + row.replace(' ', '  '))
    .join('\r\n')
  return parseLog('\uFEFF' + log, 'fixture.txt')
}

test('最后一击与死亡可晚于击杀标记，计入终点，结束后无关事件不计', () => {
  const { fights, warnings } = parse([
    '01.0008 ' + start,
    '02.0008 ' + hit,
    '11.0008 ' + kill,
    '11.0018 SPELL_DAMAGE,' +
      member +
      ',' +
      foe +
      ',1,"法术",4,Creature-1,0000000000000000,0,133,0,0,0,0,0,0,0,0,0,0,65.1,20,0,1.2,30,80,110,27,4,0,0,0,nil,nil,nil,ST',
    '11.0028 ' + hit.replace('Creature-1,"对手"', 'Creature-9,"小怪"'),
    '11.0248 UNIT_DIED,' + nobody + ',' + foe + ',0',
    '11.3308 ' + hit,
  ])
  assert.deepEqual(warnings, [])
  assert.equal(fights.length, 1)
  const f = fights[0]
  assert.equal(f.duration, 10)
  assert.equal(f.actors.find((a) => a.id === 'Player-1')?.name, '队员,甲')
  assert.deepEqual(
    f.events.map((e) => [e.kind, e.amount, e.t]),
    [
      ['damage', 80, 1],
      ['damage', 53, 10],
      ['death', undefined, 10],
    ],
  )
  assert.deepEqual(f.actors.find((a) => a.kind === 'boss')?.samples, [
    { t: 10, hp: 0, max: 133, x: 65.1, y: 20, facing: 1.2 },
  ])
  assert.equal(f.events[0].crit, true)
  assert.equal(f.events[1].excess, 27)
})

test('首领的名字和战斗名不同时，击杀后落地的最后一击也计入', () => {
  for (const [encounter, npc] of [[3478, 260202], [3499, 253218], [3499, 261811]]) {
    const unit = `Creature-0-1-1-1-${npc}-0000000001`
    const swap = (row: string) => row.replace('9001', String(encounter)).replace('Creature-1,"对手"', unit + ',"首领本人"')
    const { fights } = parse(
      ['01.0008 ' + start, '02.0008 ' + hit, '11.0008 ' + kill, '11.0018 ' + hit].map(swap),
    )
    assert.equal(fights[0].events.filter((e) => e.damage).length, 2, String(encounter))
    assert.equal(fights[0].actors.find((a) => a.id === unit)?.kind, 'boss')
  }
})

test('毫秒后面的时区写法各地不同，都能读，结果相同', () => {
  const rows = [...header, '01.0008 ' + start, '02.1238 ' + hit, '11.0008 ' + kill]
  const read = (zone: string) =>
    parseLog(
      rows
        .map((row) => '12/1/2026 08:00:' + row.replace(/(\.\d{3})8 /, (_, ms) => ms + zone + '  '))
        .join('\r\n'),
      'fixture.txt',
    )
  const china = read('8')
  assert.equal(china.fights.length, 1)
  assert.equal(china.fights[0].events.length, 1)
  for (const zone of ['0', '-5', '-10', '5.5', '-3.5', '+1', ''])
    assert.deepEqual(read(zone), china, 'offset ' + zone)
})

test('重叠战斗以各自开始时间计时，缺少结束的战斗在切换区域时截断', () => {
  const { fights } = parse([
    '01.0008 ' + start,
    '04.0008 ENCOUNTER_START,9002,"另一敌人",1,5,1',
    '05.1008 ' + hit,
    '11.0008 ' + kill,
    '13.1008 ' + hit,
    '16.0008 ZONE_CHANGE,2,"野外",0',
    '22.0008 ' + hit,
  ])
  assert.deepEqual(
    fights.map((f) => [f.result, f.duration, f.events.map((e) => e.t)]),
    [
      ['kill', 10, [4.1]],
      ['partial', 12, [1.1, 9.1]],
    ],
  )
})

test('近战优先使用落地数值，只有出手事件的日志仍可统计', () => {
  const f = parse([
    '01.0008 ' + start,
    '02.0008 ' + swing,
    '02.0018 ' + landed.replace('100,101', '75,101'),
    '11.0008 ' + kill,
    '20.0008 ' + start,
    '21.0008 ' + swing,
  ]).fights
  assert.deepEqual(
    f.map((fight) => fight.events.map((e) => e.amount)),
    [[75], [100]],
  )
  assert.equal(f[1].result, 'partial')
})

test('环境伤害只计承伤，治疗扣过量，异常行不影响后续事件', () => {
  const { fights, warnings } = parse([
    '01.0008 ' + start,
    '01.2008 SPELL_DAMAGE,' + member + ',' + foe + ',2,"残缺",1',
    '01.3008 ENVIRONMENTAL_DAMAGE,' + nobody + ',' + member + ',Fire,140,150,0,4,0,0,0,nil,nil,nil',
    '02.2008 SPELL_PERIODIC_HEAL,' + member + ',' + member + ',4,"恢复",2,86,91,25,0,1',
    '03.2008 SPELL_DAMAGE,' + member + ',' + member + ',3,"代价",4,10,12,-1,4,0,0,0,nil,nil,nil,ST',
    '11.0008 ' + kill,
  ])
  assert.equal(warnings.length, 1)
  assert.deepEqual(
    fights[0].events.map((e) => [e.amount, e.damage, e.heal, e.taken]),
    [
      [140, undefined, undefined, 'Player-1'],
      [61, undefined, 'Player-1', undefined],
      [10, undefined, undefined, 'Player-1'],
    ],
  )
})

test('旧首领仅有光环移除时，不与重置后同名首领并列', () => {
  const { fights } = parse([
    '01.0008 ' + start,
    '02.0008 ' + hit,
    '03.0008 SPELL_AURA_REMOVED,' +
      foe.replace('Creature-1', 'Creature-2') +
      ',' +
      member +
      ',5,"旧效果",1,DEBUFF',
    '11.0008 ' + kill,
  ])
  assert.deepEqual(
    fights[0].actors.filter((a) => a.kind === 'boss').map((a) => a.id),
    ['Creature-1'],
  )
})

test('小怪按交战伤害间隔切分，忽略短片段与野外', () => {
  const sequence = ['01', '02', '03', '05', '17', '18', '19', '21', '33', '35', '36']
  const { fights } = parse([
    ...sequence.map((s) => s + '.0008 ' + hit),
    '38.0008 ZONE_CHANGE,2,"野外",0',
    ...['39', '41', '43', '45'].map((s) => s + '.0008 ' + hit),
  ])
  assert.deepEqual(
    fights.map((f) => [f.result, f.duration, f.events.length]),
    [
      ['pack', 4, 4],
      ['pack', 4, 4],
    ],
  )
})

test('混合近战流按攻击方向去重，不吞掉另一方向仅有的伤害', () => {
  const reverse = landed.replace(member + ',' + foe, foe + ',' + member)
  const [f] = parse([
    '01.0008 ' + start,
    '02.0108 ' + swing,
    '02.0158 ' + reverse,
    '02.0308 ' + swing,
    '11.0008 ' + kill,
  ]).fights
  assert.equal(f.meleeFallback, 2)
  assert.equal(f.events.filter((e) => e.damage).length, 2)
  assert.equal(f.events.filter((e) => e.taken).length, 1)
  const [both] = parse([
    '01.0008 ' + start,
    '02.0108 ' + swing,
    '02.0118 ' + landed,
    '02.0158 ' + reverse,
    '11.0008 ' + kill,
  ]).fights
  assert.equal(both.meleeFallback, undefined)
  assert.equal(both.events.filter((e) => e.damage).length, 1)
})

test('副本记录长时间中断只报告时间范围，残缺尝试在最后一条事件收束', () => {
  const rows = [
    '08:00:00.0008  ' + info,
    '08:00:00.0018  ZONE_CHANGE,2981,"海加尔峰",1',
    '08:00:01.0008  ' + start,
    '08:00:30.0008  ' + hit,
    '11:48:36.0008  ' + info,
  ]
  const read = (rows: string[]) => parseLog(rows.map((x) => '12/1/2026 ' + x).join('\n'), 'gap.txt')
  const partial = read(rows)
  assert.equal(partial.fights[0].duration, 29)
  assert.equal(partial.fights[0].result, 'partial')
  assert.deepEqual(partial.gaps, [
    { from: '2026-12-01T08:00:30.000', to: '2026-12-01T11:48:36.000', mapId: 2981 },
  ])
  assert.equal(read(rows.map((r) => r.replace('11:48', '08:02'))).gaps, undefined)
  assert.equal(read(rows.map((r) => r.replace('2981,"海加尔峰",1', '1,"主城",0'))).gaps, undefined)
})

test('同一对目标的落地流中途缺失，逐击配对且保留补计在同毫秒死亡之前', () => {
  const [f] = parse([
    '01.0008 ' + start,
    '02.0008 ' + swing,
    '02.0458 ' + landed,
    '03.0008 ' + swing,
    '04.0018 ' + landed.replace('100,101', '83,101'),
    '04.0818 ' + swing,
    '05.0008 ' + swing,
    '06.0008 ' + swing,
    '06.0018 ' + landed.replace('100,101', '57,101'),
    '07.0008 ' + swing,
    '07.0008 UNIT_DIED,' + nobody + ',' + foe + ',0',
    '11.0008 ' + kill,
  ]).fights
  assert.equal(f.meleeFallback, 3)
  assert.deepEqual(
    f.events.map((e) => [e.t, e.amount]),
    [
      [1.045, 100],
      [2, 100],
      [3.001, 83],
      [4, 100],
      [5.001, 57],
      [6, 100],
      [6, undefined],
    ],
  )
})

test('双持连击仅有一条落地时先配对同额，一次落地不覆盖另一击', () => {
  const [f] = parse([
    '01.0008 ' + start,
    '02.0008 ' + swing.replace('100,101', '45,60'),
    '02.0008 ' + swing,
    '02.0008 ' + landed,
    '03.0008 ' + landed,
    '03.0018 ' + landed,
    '03.0108 ' + swing,
    '03.0208 ' + swing,
    '05.0008 ' + swing,
    '05.1508 ' + landed,
    '06.0008 ' + swing,
    '06.1518 ' + landed,
    '11.0008 ' + kill,
  ]).fights
  assert.equal(f.meleeFallback, 2)
  assert.deepEqual(
    f.events.map((e) => e.amount),
    [45, 100, 100, 100, 100, 100, 100],
  )
  assert.deepEqual(
    f.events.map((e) => e.t),
    [1, 1, 2, 2.001, 4.15, 5, 5.151],
  )
})

test('首领死亡尾包的落地记录只替换对应一击，扣除过杀，不丢同方向早先的伤害', () => {
  const [f] = parse([
    '01.0008 ' + start,
    '03.0008 ' + swing,
    '10.9818 ' + swing,
    '11.0008 ' + kill,
    '11.0018 ' + landed.replace('101,-1', '101,82'),
    '11.0338 UNIT_DIED,' + nobody + ',' + foe + ',0',
  ]).fights
  assert.equal(f.meleeFallback, 1)
  assert.deepEqual(
    f.events.map((e) => [e.t, e.amount]),
    [
      [2, 100],
      [10, 18],
      [10, undefined],
    ],
  )
})

test('打在敌方护盾上的伤害归出手者，同一击只算一次，未命中行里的数值不再加一遍', () => {
  const pet = 'Pet-1,"宠物",0x1114,0'
  const ward = foe + ',77,"护盾",2,'
  const spell = member + ',' + foe + ',1,"法术",4,'
  const bite = pet + ',' + foe + ','
  const aura = foe + ',' + foe + ',77,"护盾",2,BUFF,'
  const [f] = parse([
    '01.0008 ' + start,
    '01.5008 SPELL_SUMMON,' + member + ',' + pet + ',9,"召唤",1',
    '02.0008 SPELL_AURA_APPLIED,' + aura + '215',
    // The shield takes the whole spell, a tick, then a swing that still has a landed row.
    '03.0008 SPELL_ABSORBED,' + spell + ward + '60,90,1',
    '03.0008 SPELL_MISSED,' + spell + 'ABSORB,nil,60,90,1',
    '04.0008 SPELL_ABSORBED,' + spell + ward + '15,20,nil',
    '04.0018 SPELL_PERIODIC_MISSED,' + spell + 'ABSORB,nil,15,20,nil',
    '05.0008 SPELL_ABSORBED,' + bite + ward + '50,70,nil',
    '05.0008 SWING_DAMAGE_LANDED,' + bite + '0,70,-1,1,0,0,50,nil,nil,nil',
    '05.0008 SWING_MISSED,' + bite + 'ABSORB,nil,50,70,nil',
    // The blow that breaks it goes through for the rest.
    '06.0008 SPELL_ABSORBED,' + spell + ward + '90,120,nil',
    '06.0008 SPELL_DAMAGE,' + spell + '30,120,-1,4,0,0,90,nil,nil,nil,ST',
    '06.0008 SPELL_AURA_REMOVED,' + aura + '0',
    '07.0008 ' + hit,
    // A miss without an absorb row says nothing about the amount taken.
    '08.0008 SPELL_MISSED,' + spell + 'ABSORB,nil,60,90,1',
    // A shield on a member stays apart, whoever hits it.
    '09.0008 SPELL_ABSORBED,' + foe + ',' + member + ',2,"重击",1,' + member + ',88,"护体",2,40,40,nil',
    '11.0008 ' + kill,
  ]).fights
  const player = 'Player-1'
  assert.deepEqual(
    f.events
      .filter((e) => e.kind === 'damage')
      .map((e) => [e.t, e.src, e.spell, e.amount, e.shield, e.extra, e.crit, e.periodic, e.damage]),
    [
      [2, player, '法术', 60, 60, '护盾', true, undefined, player],
      [3, player, '法术', 15, 15, '护盾', undefined, true, player],
      [4, 'Pet-1', '近战攻击', 50, 50, '护盾', undefined, undefined, player],
      [5, player, '法术', 120, 90, '护盾', undefined, undefined, player],
      [6, player, '法术', 80, undefined, undefined, true, undefined, player],
    ],
  )
  assert.deepEqual(
    f.events.filter((e) => e.kind === 'absorb').map((e) => [e.src, e.dst, e.spell, e.amount, e.extra]),
    [[player, player, '护体', 40, '重击']],
  )
  assert.equal(f.events.filter((e) => e.kind === 'miss').length, 4)
})

test('有的护盾在自己那行多记一点，仍和同一击合成一行，跳伤也认得出', () => {
  const ward = foe + ',77,"护盾",2,'
  const spell = member + ',' + foe + ',1,"法术",4,'
  const [f] = parse([
    '01.0008 ' + start,
    '02.0008 SPELL_AURA_APPLIED,' + foe + ',' + foe + ',77,"护盾",2,BUFF',
    '03.0008 SPELL_ABSORBED,' + spell + ward + '190,190,nil',
    '03.0008 SPELL_PERIODIC_MISSED,' + spell + 'ABSORB,nil,189,190,nil',
    '04.0008 SPELL_ABSORBED,' + spell + ward + '91,121,nil',
    '04.0008 SPELL_DAMAGE,' + spell + '30,121,-1,4,0,0,90,nil,nil,nil,ST',
    // Two points apart is another hit.
    '05.0008 SPELL_ABSORBED,' + spell + ward + '52,80,nil',
    '05.0008 SPELL_DAMAGE,' + spell + '30,80,-1,4,0,0,50,nil,nil,nil,ST',
    '11.0008 ' + kill,
  ]).fights
  assert.deepEqual(
    f.events.filter((e) => e.kind === 'damage').map((e) => [e.t, e.amount, e.shield, e.periodic]),
    [
      [2, 190, 190, true],
      [3, 121, 91, undefined],
      [4, 52, 52, undefined],
      [4, 30, undefined, undefined],
    ],
  )
})

test('小怪战不用队员或其他玩家的角色名作标题', () => {
  // A mind-controlled member has the flags of an enemy and here takes the most damage.
  const charmed = hit.replace(foe, 'Player-2,"队员乙-测试甲",0x548,0').replace(',80,110,', ',800,1100,')
  const name = (...rows: string[]) =>
    parse(['01', '02', '03', '06'].flatMap((s) => rows.map((row, i) => `${s}.${i}008 ${row}`)))
      .fights.map((f) => f.name)
  assert.deepEqual(name(charmed, hit), ['对手 等 2 个目标'])
  assert.deepEqual(name(charmed), ['其他玩家'])
})

test('护盾移除时日志写明还剩多少，普通光环没有这个数', () => {
  const aura = (id: number, name: string) => foe + ',' + foe + ',' + id + ',"' + name + '",2,BUFF'
  const [f] = parse([
    '01.0008 ' + start,
    '02.0008 SPELL_AURA_APPLIED,' + aura(77, '护盾') + ',215',
    '03.0008 SPELL_AURA_REMOVED,' + aura(77, '护盾') + ',0',
    '04.0008 SPELL_AURA_APPLIED,' + aura(77, '护盾') + ',215',
    '05.0008 SPELL_AURA_REMOVED,' + aura(77, '护盾') + ',120',
    '06.0008 SPELL_AURA_APPLIED,' + aura(78, '狂怒'),
    '07.0008 SPELL_AURA_REMOVED,' + aura(78, '狂怒'),
    '11.0008 ' + kill,
  ]).fights
  assert.deepEqual(
    f.events.filter((e) => e.kind === 'remove').map((e) => [e.t, e.spellId, e.left]),
    [
      [2, 77, 0],
      [4, 77, 120],
      [6, 78, undefined],
    ],
  )
})
