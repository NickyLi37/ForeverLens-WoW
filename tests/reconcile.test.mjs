import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { exampleBattle } from '../demo.mjs'
import { appTotal, compare, createCounter } from '../scripts/reconcile.mjs'
import { parseLog } from '../src/parser.ts'

// Invented v22 rows. The boss is neutral, as some in the game are.
const mage = 'Player-1,"演示,甲",0x511,0'
const priest = 'Player-2,"演示乙",0x514,0'
const passerby = 'Player-3,"路人丙",0x518,0'
const pet = 'Pet-1,"石像",0x1114,0'
const boss = 'Creature-1,"训练首领",0x10a28,0'
const add = 'Creature-9,"训练小怪",0xa48,0'
const nobody = '0000000000000000,nil,0x80000000,0x80000000'
const spell = (src, dst, amounts) =>
  'SPELL_DAMAGE,' + src + ',' + dst + ',1,"法术",4,' + amounts + ',nil,nil,nil,ST'
const ownedBy = (unit, owner) => unit + ',' + owner + ',900,900' + ',0'.repeat(15)
const pull = [
  '00.0008 COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
  '00.0008 ZONE_CHANGE,1,"训练场",1',
  '01.0008 ENCOUNTER_START,9001,"训练首领",1,5,1',
  '02.0008 ' + spell(mage, boss, '100,130,20,4,0,0,0'),
  '03.0008 SWING_DAMAGE,' + mage + ',' + boss + ',100,101,-1,1,0,0,0,nil,nil,nil',
  '03.0058 SWING_DAMAGE_LANDED,' + mage + ',' + boss + ',75,101,-1,1,0,0,0,nil,nil,nil',
  '04.0008 SWING_DAMAGE,' + pet + ',' + boss + ',' + ownedBy('Pet-1', 'Player-1') + ',30,31,-1,1,0,0,0,nil,nil,nil',
  '05.0008 ' + spell(passerby, boss, '500,500,-1,4,0,0,0'),
  '06.0008 SPELL_HEAL,' + priest + ',' + mage + ',2,"治疗",2,86000,86000,25000,0,nil',
  '07.0008 ' + spell(boss, mage, '140,150,-1,4,0,0,0'),
  '07.5008 ENVIRONMENTAL_DAMAGE,' + nobody + ',' + priest + ',Lava,60,60,0,4,0,0,0,nil,nil,nil',
  '08.0008 UNIT_DIED,' + nobody + ',' + mage + ',1',
  '09.0008 UNIT_DIED,' + nobody + ',' + priest + ',0',
  '11.0008 ENCOUNTER_END,9001,"训练首领",1,5,1,10000',
  '11.0018 ' + spell(mage, boss, '50,50,27,4,0,0,0'),
  '11.0028 ' + spell(mage, add, '700,700,-1,4,0,0,0'),
  '11.0248 UNIT_DIED,' + nobody + ',' + boss + ',0',
]
const shielded = [
  '10.0008 ' + spell(mage, boss, '60,100,-1,4,0,0,40'),
  '10.0008 SPELL_ABSORBED,' + mage + ',' + boss + ',1,"法术",4,' + boss + ',9,"护盾",2,40,100,nil',
]
const log = (rows) => rows.map((row) => '12/1/2026 08:00:' + row.replace(' ', '  ')).join('\r\n')
function read(text) {
  const counter = createCounter()
  for (const line of text.split('\r\n')) counter.push(line)
  return { counted: counter.finish(), fights: parseLog(text, 'x').fights.filter((f) => f.encounter) }
}

test('不经解析器重算首领战：宠物、溢出、近战落地、路人、假死和结束后的一击都按规则计', () => {
  const { counted, fights } = read(log(pull.toSpliced(13, 0, ...shielded)))
  const total = counted[0].total(new Set(['Creature-1']))
  assert.deepEqual(total, { damage: 268, shield: 40, heal: 61000, taken: 200, deaths: 1 })
  assert.deepEqual(appTotal(fights[0]), total)
})

test('美洲和半小时时区的日志算出同样的数字', () => {
  const here = read(log(pull)).counted[0].total(new Set(['Creature-1']))
  for (const zone of ['-5', '-3.5', '5.75', '0']) {
    const away = pull.map((row) => row.replace(/^(\d\d\.\d{3})8 /, `$1${zone} `))
    const { counted, fights } = read(log(away))
    assert.deepEqual(counted[0].total(new Set(['Creature-1'])), here, zone)
    assert.deepEqual(appTotal(fights[0]), here, zone)
  }
})

test('击杀后 100 毫秒内只计首领受到的伤害，和应用的口径一致', () => {
  const swing = (type, amount) => type + ',' + mage + ',' + add + ',' + amount + ',100,-1,1,0,0,0,nil,nil,nil'
  const died = (unit) => 'UNIT_DIED,' + nobody + ',' + unit + ',0'
  const hit = '11.0018 ' + spell(mage, boss, '50,50,27,4,0,0,0')
  const bossDied = '11.0248 ' + died(boss)
  const cases = {
    '首领没有阵亡记录': [208, [], [hit]],
    '首领的阵亡记录晚于 100 毫秒': [208, [], [hit, '11.1208 ' + died(boss)]],
    '小怪同时倒下': [208, [], [hit, '11.0018 ' + spell(mage, add, '700,700,-1,4,0,0,0'), '11.0208 ' + died(add), bossDied]],
    '队员同时倒下': [208, [], [hit, '11.0028 ' + spell(boss, mage, '300,300,-1,4,0,0,0'), '11.0208 ' + died(mage), bossDied]],
    '打小怪的近战结束后才落地': [285, ['10.9988 ' + swing('SWING_DAMAGE', 100)], ['11.0018 ' + swing('SWING_DAMAGE_LANDED', 75), bossDied]],
  }
  for (const [name, [damage, before, after]] of Object.entries(cases)) {
    const { counted, fights } = read(log([...pull.slice(0, 13), ...before, pull[13], ...after]))
    const { rows, wrong } = compare(counted, fights)
    assert.deepEqual([wrong, rows[0].damage, rows[0]['damage taken'], rows[0].deaths], [0, String(damage), '200', '1'], name)
  }
  // Losing the killing blow is still an error.
  const { counted, fights } = read(log(pull))
  fights[0].events = fights[0].events.filter((e) => e.t < fights[0].duration)
  assert.equal(compare(counted, fights).rows[0].damage, '208, app 185')
  assert.equal(compare(counted, fights).wrong, 1)
})

test('两场首领战几乎同时结束，各自的最后一击都算', () => {
  const second = 'Creature-2,"训练首领乙",0xa48,0'
  const { counted, fights } = read(log([
    ...pull.slice(0, 3),
    '01.5008 ENCOUNTER_START,9002,"训练首领乙",1,5,1',
    '02.0008 ' + spell(mage, boss, '100,100,-1,4,0,0,0'),
    pull[13],
    '11.0508 ENCOUNTER_END,9002,"训练首领乙",1,5,1,9500',
    '11.0608 ' + spell(mage, boss, '7,7,-1,4,0,0,0'),
    '11.0608 ' + spell(mage, second, '8,8,-1,4,0,0,0'),
  ]))
  const { rows, wrong } = compare(counted, fights)
  assert.deepEqual([wrong, ...rows.map((r) => r.damage)], [0, '107', '108'])
})

test('空白重置没有可以核对的数字，不算缺场；缺了一场有内容的仍算', () => {
  const reset = (...between) => read(log([
    ...pull.slice(0, 2), '00.2008 ' + pull[2].slice(8), ...between,
    '00.2208 ENCOUNTER_END,9001,"训练首领",1,5,0,1', ...pull.slice(2),
  ]))
  const { counted, fights } = reset()
  assert.equal(fights.length, 1)
  const { rows, wrong } = compare(counted, fights)
  assert.deepEqual([wrong, ...rows.map((r) => r.result)], [0, 'empty reset', 'kill'])
  const real = reset('00.2108 ' + spell(mage, boss, '9,9,-1,4,0,0,0'))
  assert.equal(compare(real.counted, real.fights).wrong, 0)
  assert.equal(compare(real.counted, real.fights.slice(1)).wrong, 1)
})

test('神牧在战斗里受了致命一击，救赎之魂结束后才写下的阵亡也算', () => {
  const info = (id, spec) => '01.0018 COMBATANT_INFO,' + [id, ...Array(23).fill(0), spec].join(',')
  const lethal = '08.0008 ' + spell(boss, priest, '400,400,120,4,0,0,0')
  const died = ' UNIT_DIED,' + nobody + ',' + priest + ',0'
  const wipe = pull[13].replace(',1,10000', ',0,10000')
  const next = '12.0008 ENCOUNTER_START,9002,"训练首领乙",1,5,1'
  const deaths = (spec, ...rows) => {
    const { counted, fights } = read(log([
      ...pull.slice(0, 3), info('Player-1', 1482), info('Player-2', spec), ...pull.slice(3, 5), ...rows,
    ]))
    const { rows: [row], wrong } = compare(counted, fights)
    return [row.deaths, wrong]
  }
  assert.deepEqual(deaths(1487, lethal, wipe, '20.0008' + died), ['1', 0])
  // The second marker of the same death, a death long after the hit and one after the next start.
  assert.deepEqual(deaths(1487, lethal, '08.0108' + died, wipe, '20.0008' + died), ['1', 0])
  assert.deepEqual(deaths(1487, lethal, wipe, '24.0008' + died), ['0', 0])
  assert.deepEqual(deaths(1487, lethal, wipe, next, '20.0008' + died), ['0', 0])
  assert.deepEqual(deaths(1484, lethal, wipe, '20.0008' + died), ['0', 0])
})

test('团灭结束后三秒内才写下的阵亡也算，已经倒下的、路人、假死和下一场的不算', () => {
  const wipe = pull[13].replace(',1,10000', ',0,10000')
  const died = (unit, feigned = 0) => ' UNIT_DIED,' + nobody + ',' + unit + ',' + feigned
  const next = '12.0008 ENCOUNTER_START,9002,"训练首领乙",1,5,1'
  const count = (end, ...rows) => {
    const { counted, fights } = read(log([...pull.slice(0, 11), end, ...rows]))
    const { rows: [row], wrong } = compare(counted, fights)
    return [row.deaths, wrong]
  }
  const cases = {
    '三秒整': ['1', wipe, '14.0008' + died(priest)],
    '写了两遍': ['1', wipe, '11.5008' + died(priest), '11.6008' + died(priest)],
    '两个人': ['2', wipe, '11.5008' + died(priest), '12.5008' + died(mage)],
    '超过三秒': ['0', wipe, '14.0018' + died(priest)],
    '下一场已经开始': ['0', wipe, next, '12.5008' + died(priest)],
    '已经离开副本': ['0', wipe, '11.2008 ZONE_CHANGE,2,"城里",0', '11.5008' + died(priest)],
    '路人': ['0', wipe, '11.5008' + died(passerby)],
    '假死': ['0', wipe, '11.5008' + died(priest, 1)],
    '击杀': ['0', pull[13], '11.5008' + died(priest)],
  }
  for (const [name, [deaths, ...rows]] of Object.entries(cases))
    assert.deepEqual(count(...rows), [deaths, 0], name)
  // Dead before the end. What follows is the same death, or one after a resurrection.
  const { counted, fights } = read(log([...pull.slice(0, 13), wipe, '11.5008' + died(priest)]))
  const { rows, wrong } = compare(counted, fights)
  assert.deepEqual([rows[0].deaths, wrong], ['1', 0])
  // An app that loses such a death is still caught.
  fights[0].events = fights[0].events.filter((e) => e.kind !== 'death')
  assert.equal(compare(counted, fights).wrong, 1)
})

test('没有结束标记的场次算到应用认定的结束时刻，之后的小怪不算进来', () => {
  const { counted, fights } = read(log([
    ...pull.slice(0, 13),
    '40.0008 ' + spell(mage, add, '700,700,-1,4,0,0,0'),
    '41.0008 UNIT_DIED,' + nobody + ',' + priest + ',0',
    '50.0008 ENCOUNTER_START,9001,"训练首领",1,5,1',
    '51.0008 ' + spell(mage, boss, '80,80,-1,4,0,0,0'),
    '52.0008 ENCOUNTER_END,9001,"训练首领",1,5,0,2000',
  ]))
  const { rows, wrong } = compare(counted, fights)
  assert.deepEqual(rows.map((r) => [r.result, r.damage]), [['partial', '185'], ['wipe', '80']])
  assert.equal(wrong, 0)
})

test('没有写明主人的宠物也计入团队伤害，和应用一致', () => {
  const plain = pull.map((row) => row.replace('ENABLED,1', 'ENABLED,0').replace(ownedBy('Pet-1', 'Player-1') + ',', ''))
  const { counted, fights } = read(log(plain))
  assert.ok(fights[0].actors.some((a) => a.name === '未归属宠物'))
  const { rows, wrong } = compare(counted, fights)
  assert.deepEqual([wrong, rows[0].damage], [0, '208'])
})

test('内置演示的每一场首领战，两种读法结果相同', () => {
  const { counted, fights } = read(exampleBattle())
  const { rows, wrong } = compare(counted, fights)
  assert.equal(rows.length, 18)
  assert.equal(wrong, 0)
})

test('误差超过千分之一、阵亡数不同或缺少战斗都算不一致', () => {
  const { counted, fights } = read(log(pull))
  const heal = fights[0].events.find((e) => e.heal)
  heal.amount += 50
  assert.deepEqual(compare(counted, fights), {
    wrong: 0,
    rows: [{
      start: '12-01 08:00:01', pull: '9001 训练首领', result: 'kill', damage: '208',
      'on enemy shields': '0', healing: '61,000, app 61,050', 'damage taken': '200', deaths: '1',
    }],
  })
  heal.amount += 50
  assert.equal(compare(counted, fights).wrong, 1)
  fights[0].events = fights[0].events.filter((e) => e.kind !== 'death')
  assert.equal(compare(counted, fights).wrong, 2)
  assert.equal(compare([], fights).wrong, 1)
  assert.equal(compare(counted, []).rows[0].result, 'not in the app')
})

test('命令只输出首领战总数，不输出角色名；没有可核对的内容时报错', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lens-reconcile-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const run = (...args) =>
    spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/reconcile.mjs', ...args], { encoding: 'utf8' })
  const file = join(dir, 'sample.txt')
  writeFileSync(file, log(pull))
  const done = run(file)
  assert.equal(done.status, 0)
  assert.match(done.stdout, /训练首领[^]+1 boss pulls\. All totals agree within 0\.1 %\./)
  assert.doesNotMatch(done.stdout, /Player-|演示|路人|石像/)

  const otherGame = join(dir, 'other.txt')
  writeFileSync(file, log(pull.slice(0, 2)))
  writeFileSync(otherGame, log([pull[0].replace('PROJECT_ID,18', 'PROJECT_ID,1')]))
  for (const [args, message] of [
    [[], /^Name a combat log/m],
    [[file], /^No boss pull in this file\.$/m],
    [[join(dir, 'missing.txt')], /^Cannot read .+missing\.txt: ENOENT/m],
    [[otherGame], /^Cannot read .+other\.txt: .+_forever_/m],
  ]) {
    const { status, stdout, stderr } = run(...args)
    assert.deepEqual([status, stdout], [1, ''])
    assert.match(stderr, message)
    assert.doesNotMatch(stderr, /^ {4}at /m)
  }
})
