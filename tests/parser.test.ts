import test from 'node:test'
import assert from 'node:assert/strict'
import { resultName } from '../src/analysis.ts'
import { clientCatalog } from '../src/catalog.ts'
import { strays } from '../src/model.ts'
import { instanceMaps, parseLog } from '../src/parser.ts'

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

test('不为只有标记的毫秒重置弹出战报，保留有攻击的短战斗和真实击杀', () => {
  const reset = 'ENCOUNTER_END,9001,"对手",1,5,0,1'
  const rows = [
    '01.0008 ' + start, '01.0068 ' + reset,
    '02.0008 ' + start, '02.0018 ' + hit, '02.0048 ' + reset,
    '03.0008 ' + start, '03.0048 ' + kill,
  ]
  const { fights, warnings, emptyResets } = parse(rows)
  assert.deepEqual(emptyResets, [{
    started: '2026-12-01T08:00:01.000', encounter: 9001, name: '对手', duration: 0.006,
  }])
  assert.deepEqual(fights.map((f) => f.result), ['wipe', 'kill'])
  assert.equal(fights[0].events.length, 1)
  assert.ok(warnings.some((x) => x.includes('瞬间重置')))
})

test('开打前用的药水不随空白重置一起丢掉，算到下一次开打之前', () => {
  const drink = '01.0008 SPELL_CAST_SUCCESS,' + member + ',' + nobody + ',17531,"特效法力药水",1'
  const reset = ['02.0008 ' + start, '02.0018 ENCOUNTER_END,9001,"对手",1,5,0,1']
  const real = ['04.0008 ' + start, '05.0008 ' + hit, '14.0008 ' + kill]
  for (const between of [[], reset, [...reset, '03.0008 ' + start, '03.0018 ' + reset[1].slice(8)]]) {
    const { fights } = parse([drink, ...between, ...real])
    assert.equal(fights.length, 1)
    const actor = fights[0].actors.find((a) => a.id === 'Player-1')
    assert.deepEqual(actor?.prep, [{ t: -3, spell: 17531 }])
  }
})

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
  for (const [encounter, npc] of [
    [3478, 260202], [3499, 253218], [3499, 261811], [243, 9034], [243, 9040], [548, 6907],
  ]) {
    const unit = `Creature-0-1-1-1-${npc}-0000000001`
    const swap = (row: string) => row.replace('9001', String(encounter)).replace('Creature-1,"对手"', unit + ',"首领本人"')
    const { fights } = parse(
      ['01.0008 ' + start, '02.0008 ' + hit, '11.0008 ' + kill, '11.0018 ' + hit].map(swap),
    )
    assert.equal(fights[0].events.filter((e) => e.damage).length, 2, String(encounter))
    assert.equal(fights[0].actors.find((a) => a.id === unit)?.kind, 'boss')
  }
})

test('没有单位和战斗同名时，血量最高的敌人当作首领，击杀瞬间打在它身上的伤害也计入', () => {
  const strike = (id: string, name: string, hp: number, max: number) =>
    `SPELL_DAMAGE,${member},${id},"${name}",0xa48,0,1,"法术",4,${id},0000000000000000,${hp},${max}` +
    ',0,0,0,0,0,0,0,0,0,0,65.1,20,0,1.2,30,80,110,-1,4,0,0,0,nil,nil,nil,ST'
  const { fights } = parse([
    '01.0008 ' + start,
    '02.0008 ' + strike('Creature-5', '男爵', 5000, 6000),
    '03.0008 ' + strike('Creature-6', '护卫', 500, 1000),
    '11.0008 ' + kill,
    '11.0018 ' + strike('Creature-6', '护卫', 0, 1000),
    '11.0018 ' + strike('Creature-5', '男爵', 0, 6000),
    '11.0248 UNIT_DIED,' + nobody + ',Creature-5,"男爵",0xa48,0,0',
  ])
  const [f] = fights
  assert.equal(f.guessed, true)
  assert.deepEqual(f.actors.filter((a) => a.kind === 'boss').map((a) => a.name), ['男爵'])
  assert.deepEqual(f.events.map((e) => [e.kind, e.dst, e.t]), [
    ['damage', 'Creature-5', 1],
    ['damage', 'Creature-6', 2],
    ['damage', 'Creature-5', 10],
    ['death', 'Creature-5', 10],
  ])
})

test('没有登记的多首领战里血量相当的都算首领，没有血量采样时不猜', () => {
  const strike = (id: string, name: string, max: number, sampled: boolean) =>
    `SPELL_DAMAGE,${member},${id},"${name}",0xa48,0,1,"法术",4,` +
    (sampled
      ? `${id},0000000000000000,${max},${max},0,0,0,0,0,0,0,0,0,0,65.1,20,0,1.2,30,`
      : '') +
    '80,110,-1,4,0,0,0,nil,nil,nil,ST'
  const council = (sampled: boolean) =>
    parse([
      '01.0008 ' + start,
      '02.0008 ' + strike('Creature-5', '长姐', 6000, sampled),
      '03.0008 ' + strike('Creature-6', '次姐', 5000, sampled),
      '04.0008 ' + strike('Creature-7', '侍从', 1000, sampled),
      '11.0008 ' + kill,
      // Either of them may take the last blow.
      '11.0018 ' + strike('Creature-6', '次姐', 5000, sampled),
    ]).fights[0]
  const f = council(true)
  assert.equal(f.guessed, true)
  assert.deepEqual(f.actors.map((a) => [a.name, a.kind]), [
    ['队员,甲', 'player'], ['长姐', 'boss'], ['次姐', 'boss'], ['侍从', 'enemy'],
  ])
  assert.equal(f.events.filter((e) => e.damage).length, 4)
  const blind = council(false)
  assert.equal(blind.guessed, undefined)
  assert.ok(blind.actors.every((a) => a.kind !== 'boss'))
})

test('没有写明主人的宠物记在「未归属宠物」名下，带本人标记的归记录者，团外的不算', () => {
  const bite = (id: string, flags: string) =>
    `SWING_DAMAGE,${id},"宠物",${flags},0,${foe},40,40,-1,1,0,0,0,nil,nil,nil`
  const totem = 'Creature-0-1-1-1-2630-1'
  const log = (...rows: string[]) =>
    parse(['01.0008 ' + start, '02.0008 ' + hit, ...rows, '11.0008 ' + kill])
  const { fights, warnings } = log(
    '03.0008 ' + bite('Pet-1', '0x1114'),
    '04.0008 ' + bite('Pet-2', '0x1112'),
    '05.0008 ' + bite('Pet-3', '0x1111'),
    '06.0008 ' + bite(totem, '0x2114'),
    '07.0008 ' + bite('Pet-4', '0x1118'),
    '07.5008 SPELL_SUMMON,' + member + ',Pet-5,"宠物",0x1114,0,9,"召唤",1',
    '08.0008 ' + bite('Pet-5', '0x1114'),
  )
  const [f] = fights
  assert.deepEqual(
    f.events.filter((e) => e.kind === 'damage').map((e) => [e.src, e.damage]),
    [
      ['Player-1', 'Player-1'], ['Pet-1', strays], ['Pet-2', strays], ['Pet-3', 'Player-1'],
      [totem, strays], ['Pet-4', undefined], ['Pet-5', 'Player-1'],
    ],
  )
  assert.deepEqual(f.actors.at(-1), { id: strays, name: '未归属宠物', kind: 'pet', samples: [] })
  assert.ok(warnings.some((x) => x.includes('未归属宠物')))
  // With two characters marked as the recorder, neither of them owns the pet for certain.
  const twice = log(
    '03.0008 ' + hit.replace('Player-1,"队员,甲"', 'Player-2,"队员,乙"'),
    '05.0008 ' + bite('Pet-3', '0x1111'),
  )
  assert.equal(twice.fights[0].events.at(-1)!.damage, strays)
  const tidy = log('05.0008 ' + bite('Pet-3', '0x1111'))
  assert.ok(tidy.fights[0].actors.every((a) => a.id !== strays))
  assert.deepEqual(tidy.warnings, [])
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

test('夜里拨钟时接着原来的时钟走，场次不乱序，下一晚按新的时钟', () => {
  const zone = 'ZONE_CHANGE,1,"训练场",1'
  const read = (rows: string[]) => parseLog(rows.join('\n'), 'clock.txt').fights
  // Europe sets the clock back from 3:00 to 2:00. The first pull goes on through the change.
  const autumn = read([
    '10/25/2026 02:59:00.0002  ' + info,
    '10/25/2026 02:59:00.0002  ' + zone,
    '10/25/2026 02:59:50.0002  ' + start,
    '10/25/2026 02:00:05.0001  ' + hit,
    '10/25/2026 02:00:10.0001  ' + kill,
    '10/25/2026 02:45:00.0001  ' + start,
    '10/25/2026 02:45:20.0001  ' + kill,
    '10/25/2026 20:00:00.0001  ' + start,
    '10/25/2026 20:00:30.0001  ' + kill,
  ])
  assert.deepEqual(
    autumn.map((f) => [f.started, f.duration]),
    [
      ['2026-10-25T02:59:50.000', 20],
      ['2026-10-25T03:45:00.000', 20],
      ['2026-10-25T20:00:00.000', 30],
    ],
  )
  assert.equal(autumn[0].events[0].t, 15)
  const spring = read([
    '3/8/2026 01:50:00.000-5  ' + info,
    '3/8/2026 01:50:00.000-5  ' + zone,
    '3/8/2026 01:50:00.000-5  ' + start,
    '3/8/2026 01:51:00.000-5  ' + kill,
    '3/8/2026 03:10:00.000-4  ' + start,
    '3/8/2026 03:11:00.000-4  ' + kill,
  ])
  assert.deepEqual(spring.map((f) => f.started.slice(11, 16)), ['01:50', '02:10'])
})

test('重叠战斗以各自开始时间计时，缺少结束的战斗止于最后一次交手', () => {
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
      ['partial', 9.1, [1.1, 9.1]],
    ],
  )
})

test('没有结束标记时止于最后一次交手，首领全部倒下才推定击杀', () => {
  const fall = 'UNIT_DIED,' + nobody + ',' + foe + ',0'
  const trash = hit.replace(foe, 'Creature-9,"小怪",0xa48,0')
  const outcome = (...rows: string[]) =>
    parse(['01.0008 ' + start, '02.0008 ' + hit, ...rows, '55.0008 ZONE_CHANGE,2,"野外",0']).fights
      .map((f) => [f.result, f.inferred, f.duration, f.events.length])
  // The way out, and trash met on it, are not part of the pull.
  assert.deepEqual(outcome('06.0008 ' + hit), [['partial', undefined, 5, 2]])
  assert.deepEqual(outcome('06.0008 ' + hit, '30.0008 ' + trash), [['partial', undefined, 5, 2]])
  // A boss that comes back after a silence still is.
  assert.deepEqual(outcome('30.0008 ' + hit, '34.0008 ' + trash), [['partial', undefined, 33, 3]])
  // The member's death a moment after the last blow counts, as in a trash fight.
  const death = 'UNIT_DIED,' + nobody + ',' + member + ',0'
  assert.deepEqual(outcome('06.0008 ' + hit, '06.0508 ' + death), [['partial', undefined, 5.05, 3]])

  assert.deepEqual(outcome('06.0008 ' + hit, '06.0208 ' + fall, '06.0308 ' + hit, '30.0008 ' + trash), [
    ['kill', true, 5.03, 4],
  ])
  // Neither is who was met only then.
  const [pull] = parse(['01.0008 ' + start, '02.0008 ' + hit, '30.0008 ' + trash]).fights
  assert.deepEqual(pull.actors.map((a) => a.id), ['Player-1', 'Creature-1'])
  // Feigned, or up again: no kill.
  assert.deepEqual(outcome('06.0008 ' + fall.replace(/0$/, '1')), [['partial', undefined, 1, 1]])
  assert.deepEqual(outcome('06.0008 ' + fall, '08.0008 ' + hit), [['partial', undefined, 7, 3]])

  const council = (npc: number) => `Creature-0-1-329-1-${npc}-1,"首领${npc}",0xa48,0`
  const open = 'ENCOUNTER_START,3760,"双首领",1,5,329'
  const pair = (...rows: string[]) =>
    parse(['01.0008 ' + open, ...[16101, 16102].map((n) => '02.0008 ' + hit.replace(foe, council(n))), ...rows])
      .fights.map((f) => [f.result, f.inferred, f.duration])
  const first = '06.0008 ' + fall.replace(foe, council(16102))
  assert.deepEqual(pair(first), [['partial', undefined, 1]])
  assert.deepEqual(pair(first, '09.0008 ' + fall.replace(foe, council(16101))), [['kill', true, 8]])
})

test('有首领没露面、没倒下或又站起来时不推定击杀', () => {
  const unit = (npc: number, n = 1) => `Creature-0-1-329-1-${npc}-${n},"首领${npc}",0xa48,0`
  const blow = (at: number, who: string) => at + '.0008 ' + hit.replace(foe, who)
  const falls = (at: number, who: string) => `${at}.0008 UNIT_DIED,${nobody},${who},0`
  const outcome = (id: number, ...rows: string[]) =>
    parse([
      `10.0008 ENCOUNTER_START,${id},"对手",1,5,329`,
      ...rows,
      '59.0008 ZONE_CHANGE,2,"野外",0',
    ]).fights.map((f) => [f.result, f.duration])[0]

  // The second and third of three bosses, or two of four, never showed up.
  const [first, second, third] = [250080, 250081, 261790].map((n) => unit(n))
  assert.deepEqual(outcome(3339, blow(11, second), falls(20, second)), ['partial', 1])
  const all = [blow(11, first), blow(12, second), blow(13, third), falls(20, third), falls(21, first)]
  assert.deepEqual(outcome(3339, ...all), ['partial', 3])
  assert.deepEqual(outcome(3339, ...all, falls(25, second)), ['kill', 15])

  // The commander is raised again after his first death.
  const [commander, inquisitor] = [unit(3976), unit(3977)]
  const church = [blow(11, commander), falls(15, commander), blow(16, inquisitor)]
  assert.deepEqual(outcome(450, ...church, falls(20, inquisitor)), ['kill', 10])
  const raised = `18.0008 SPELL_RESURRECT,${inquisitor},${commander},9232,"血色复活",0x2`
  assert.deepEqual(outcome(450, ...church, raised, falls(20, inquisitor)), ['partial', 6])
  assert.deepEqual(
    outcome(450, ...church, raised, falls(20, inquisitor), blow(21, commander), falls(22, commander)),
    ['kill', 12],
  )
  // This one changes its shape and falls under its first number.
  assert.deepEqual(outcome(478, blow(11, unit(10812)), falls(20, unit(10812))), ['kill', 10])

  // A boss that acts seconds after its death is up again. What it left on the floor is not.
  const boss = unit(250077)
  const down = [blow(11, boss), falls(20, boss)]
  const burn = (at: number, type: string) =>
    `${at}.0008 ${type},${boss},${member},90004,"裂地",0x1,500,500,-1,1,0,0,0,nil,nil,nil,ST`
  assert.deepEqual(outcome(3346, ...down, burn(21, 'SPELL_DAMAGE'), burn(25, 'SPELL_PERIODIC_DAMAGE')), [
    'kill',
    10,
  ])
  assert.deepEqual(outcome(3346, ...down, burn(31, 'SPELL_DAMAGE')), ['partial', 21])

  // Nobody listed the bosses of this one. An enemy that fights on for long may be another of them.
  const [guard, late] = [unit(7, 2), unit(8, 3)]
  const named = ['11.0008 ' + hit, blow(12, guard), '20.0008 UNIT_DIED,' + nobody + ',' + foe + ',0']
  assert.deepEqual(outcome(9001, ...named, blow(29, guard)), ['kill', 10])
  assert.deepEqual(outcome(9001, ...named, blow(29, guard), blow(31, guard)), ['partial', 21])
  assert.deepEqual(outcome(9001, ...named, blow(29, guard), blow(31, guard), falls(35, guard)), ['kill', 25])
  assert.deepEqual(outcome(9001, ...named, blow(25, late), blow(33, late), blow(41, late)), ['kill', 10])
})

test('没有结束标记的击杀不拖到下一个首领，也不算作战斗重叠', () => {
  const { fights, warnings } = parse([
    '01.0008 ' + start,
    '02.0008 ' + hit,
    '06.0008 ' + hit,
    '06.0008 UNIT_DIED,' + nobody + ',' + foe + ',0',
    '40.0008 ' + start.replace('9001', '9002'),
    '41.0008 ' + hit,
    '45.0008 ' + kill.replace('9001', '9002'),
  ])
  assert.deepEqual(
    fights.map((f) => [f.encounter, f.result, f.inferred, f.duration]),
    [
      [9001, 'kill', true, 5],
      [9002, 'kill', undefined, 5],
    ],
  )
  assert.deepEqual(fights.map(resultName), ['击杀（推定）', '击杀'])
  assert.deepEqual(warnings, [])
})

test('没有结束标记的首领战之后，小怪和战前用药照常记录，首领回来则都算同一场', () => {
  const add = 'Creature-9,"小怪",0xa48,0'
  const trash = (...at: number[]) =>
    at.map((t) => String(t).padStart(2, '0') + '.0008 ' + hit.replace(foe, add))
  const potion = `27.0008 SPELL_CAST_SUCCESS,${member},${nobody},17531,"恢复法力",0x1`
  const read = (...rows: string[]) =>
    parse(['01.0008 ' + start, '02.0008 ' + hit, '06.0008 ' + hit, ...rows]).fights
  const list = (...rows: string[]) => read(...rows).map((f) => [f.result, f.duration, f.events.length])
  const fall = '06.0008 UNIT_DIED,' + nobody + ',' + foe + ',0'
  const next = ['40.0008 ' + start.replace('9001', '9002'), '41.0008 ' + hit, '45.0008 ' + kill.replace('9001', '9002')]
  const packs = [...trash(8, 10, 12, 14), ...trash(30, 32, 34, 36)]
  const after = [['pack', 6, 4], ['pack', 6, 4]]

  // A kill, then a pull that was lost.
  assert.deepEqual(list(fall, ...packs, ...next), [['kill', 5, 3], ...after, ['kill', 5, 1]])
  assert.deepEqual(list(...trash(20, 22, 24, 26), ...next), [['partial', 5, 2], after[0], ['kill', 5, 1]])
  assert.deepEqual(list(...trash(20, 22, 24, 26)), [['partial', 5, 2], after[0]])
  const [, , boss] = read(...trash(18, 20, 22, 24), potion, ...next)
  assert.deepEqual(boss.actors.find((a) => a.kind === 'player')?.prep, [{ t: -13, spell: 17531 }])

  // The boss was only away for a while, or its marker came late.
  assert.deepEqual(list(...trash(20, 22, 24, 26), potion, '30.0008 ' + hit), [['partial', 29, 8]])
  assert.deepEqual(list(fall, ...trash(8, 10, 12, 14), '15.0008 ' + kill), [['kill', 14, 7]])
})

test('日志时间往回跳超过几秒时只提示一次，几毫秒的错位不提示', () => {
  const at = (...rows: string[]) =>
    parse(['31.0008 ' + start, '32.0008 ' + hit, ...rows, '41.0008 ' + kill]).warnings
  assert.deepEqual(at('31.9958 ' + hit), [])
  assert.deepEqual(at('10.0008 ' + hit, '09.0008 ' + hit), [
    '日志的时间中途往回跳过，那前后的战斗时长可能不准。',
  ])
})

test('换区补写光环保留原时间和合剂证据，随后战斗真的回跳仍要提示', () => {
  const aura = 'SPELL_AURA_APPLIED,' + member + ',' + member + ',17627,"合剂",1,BUFF'
  const rows = ['31.0008 ZONE_CHANGE,2,"副本",1', '11.0008 ' + aura,
    '15.0008 ' + aura.replace('17627', '2457')]
  const normal = parse([...rows, '35.0008 ' + start, '36.0008 ' + hit, '45.0008 ' + kill])
  assert.deepEqual(normal.warnings, [])
  const flask = normal.fights[0].actors.find((a) => a.id === 'Player-1')?.flaskAtPull
  assert.equal(flask?.spell, 17627)
  assert.equal(flask?.seen, -24)
  const rewind = parse([...rows, '16.0008 ' + start, '17.0008 ' + hit, '26.0008 ' + kill])
  assert.ok(rewind.warnings.some((w) => w.includes('往回跳')))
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

test('记录者不在旁边时日志把怪写成中立，照样算交手，一击就死的小动物不算', () => {
  const far = foe.replace('0xa48', '0xa28')
  const strike = hit.replace(foe, far)
  const back = hit.replace(member + ',' + foe, far + ',' + member)
  const packs = (...rows: string[]) =>
    parse(rows).fights.map((f) => [f.name, f.started.slice(17, 19), f.duration, f.events.length])
  // The creature begins, and the blow that kills it still counts.
  const last = strike.replace(',-1,', ',5,')
  assert.deepEqual(
    packs('01.0008 ' + back, '02.0008 ' + strike, '04.0008 ' + back, '06.0008 ' + last),
    [['对手', '01', 5, 4]],
  )
  // A rat has eight points of health. The rest of the blow is too much.
  const rat = (n: number) =>
    hit.replace(foe, `Creature-0-1-1-1-4075-${n},"老鼠",0xa28,0`).replace(',-1,', ',72,')
  assert.deepEqual(packs(...[1, 2, 4, 6].map((s) => `0${s}.0008 ` + rat(s))), [])
  // Neither one shot before the fight nor one after it makes that longer.
  const fight = [4, 5, 7, 9].map((s) => `0${s}.0008 ` + strike)
  assert.deepEqual(packs('01.0008 ' + rat(1), ...fight, '18.0008 ' + rat(2)), [['对手', '04', 5, 4]])
  // Traps and duels are no trash, though they are neutral as well.
  for (const unit of ['GameObject-1,"炮弹",0x4228,0', 'Player-7,"决斗者",0x528,0'])
    assert.deepEqual(packs(...[1, 2, 4, 6].map((s) => `0${s}.0008 ` + back.replace(far, unit))), [])
})

test('有队员阵亡的小怪战再短也留下，没人还手时以伤人的怪为名，打过的首领不算小怪', () => {
  const [fish, ghost] = ['暗暮狂鱼', '鬼灵虐待者'].map((name, i) => `Creature-${i + 2},"${name}",0xa48,0`)
  const bite = (unit: string, amount = 80) =>
    hit.replace(member + ',' + foe, unit + ',' + member).replace(',80,', ',' + amount + ',')
  const fall = 'UNIT_DIED,' + nobody + ',' + member + ',0'
  const fights = (...rows: string[]) =>
    parse(rows).fights.map((f) => [
      f.result, f.name, f.duration, f.events.filter((e) => e.kind === 'death').length,
    ])
  const eaten = ['01.0008 ' + bite(fish), '02.0008 ' + bite(ghost, 90)]
  assert.deepEqual(fights(...eaten, '02.0408 ' + fall), [['pack', '鬼灵虐待者 等 2 个目标', 1.04, 1]])
  // Whoever gets away from them has no fight to look at, and a fall is none.
  assert.deepEqual(fights(...eaten, '04.0008 ' + bite(fish), '06.0008 ' + bite(fish)), [])
  assert.deepEqual(fights('02.0408 ' + fall), [])

  // The pull was over, and its boss killed the last member four seconds later.
  const lost = ['01.0008 ' + start, '02.0008 ' + hit, '05.0008 ENCOUNTER_END,9001,"对手",1,5,0,4000']
  const end = ['09.0008 ' + bite(foe), '10.0008 ' + bite(foe), '10.0408 ' + fall]
  assert.deepEqual(fights(...lost, ...end), [['wipe', '对手', 4, 0]])
  assert.deepEqual(fights(...lost, '09.0008 ' + hit, ...end.slice(1)), [['wipe', '对手', 4, 0]])
  assert.deepEqual(fights(...lost, '09.0008 ' + bite(fish), ...end), [
    ['wipe', '对手', 4, 0],
    ['pack', '暗暮狂鱼', 1.04, 1],
  ])
  // The next pull was already running when the recorder came back. That one stays.
  const again = [20, 22, 24, 26].map((s) => `${s}.0008 ` + hit)
  assert.deepEqual(fights(...lost, ...again), [['wipe', '对手', 4, 0], ['pack', '对手', 6, 0]])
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

test('进本时难度写成 0 的已知副本照常记录小怪，主城和野外仍不记录', () => {
  const other = hit.replace(foe, 'Creature-9,"小怪",0xa48,0')
  const trash = (...at: number[]) => at.map((s) => String(s).padStart(2, '0') + '.0008 ' + other)
  const { fights } = parse([
    '00.5008 ZONE_CHANGE,1,"主城",0',
    ...trash(1, 2, 3, 6),
    '10.0008 ZONE_CHANGE,249,"奥妮克希亚的巢穴",0',
    ...trash(11, 12, 13, 16),
    // The first boss tells the difficulty. Another 0 on the way changes nothing.
    '30.0008 ' + start,
    ...trash(31),
    '32.0008 ZONE_CHANGE,249,"奥妮克希亚的巢穴",0',
    ...trash(35),
    '36.0008 ' + kill,
    ...trash(40, 41, 42, 45),
    '50.0008 ZONE_CHANGE,1,"野外",0',
    ...trash(51, 52, 53, 56),
  ])
  assert.deepEqual(
    fights.map((f) => [f.result, f.mapId, f.difficulty, f.duration]),
    [
      ['pack', 249, 0, 5],
      ['kill', 1, 1, 6],
      ['pack', 249, 1, 5],
    ],
  )
  assert.deepEqual([...instanceMaps], [...new Set(clientCatalog.map((b) => b.mapId))].sort((a, b) => a - b))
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
  const city = read(rows.map((r) => r.replace('2981,"海加尔峰",1', '1,"主城",0')))
  assert.equal(city.gaps, undefined)
  // When the log was written does not depend on the place or on the length of the break.
  assert.deepEqual(city.recordings, [
    { from: '2026-12-01T08:00:00.000', to: '2026-12-01T08:00:30.000' },
    { from: '2026-12-01T11:48:36.000', to: '2026-12-01T11:48:36.000' },
  ])
  assert.equal(read([]).recordings, undefined)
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
