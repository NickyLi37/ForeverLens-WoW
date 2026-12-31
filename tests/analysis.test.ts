import assert from 'node:assert/strict'
import test from 'node:test'
import { roster, summarize, atOrBefore, clock, fightLength, suspectedReset } from '../src/analysis.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

test('短于一秒的尝试与零时刻分开显示，精确时钟保留毫秒', () => {
  assert.equal(fightLength(0.814, false), '<1 秒')
  assert.equal(fightLength(0.814, true), '<1 s')
  assert.equal(fightLength(0), '00:00')
  assert.equal(clock(0.814, true), '00:00.814')
  assert.equal(fightLength(1), '00:01')
  assert.equal(fightLength(65.9), '01:05')
})

test('近战和法术的护盾吸收来自施盾人，不重复计作有效治疗', () => {
  const prefix = '10/18/2026 20:00:'
  const caster = 'Player-99,"护盾施法者",0x512,0'
  const target = 'Player-98,"目标",0x511,0'
  const hit = 'SPELL_ABSORBED,Creature-1,"测试首领",0xa48,0,' + target + ','
  const shield = caster + ',100,"模拟护盾",2,150,340,nil'
  const input = [
    '00.0008  ENCOUNTER_START,100,"测试首领",1,5,1',
    '01.0018  ' + hit + shield,
    '02.1238  ' + hit + '200,"冲击波",4,' + shield,
    '03.3338  ENCOUNTER_END,100,"测试首领",1,5,0,3333',
  ]
    .map((line) => prefix + line)
    .join('\n')
  const f = parseLog(input, 'test.txt').fights[0]
  assert.deepEqual(
    f.events.map((e) => [e.kind, e.extra, e.amount, e.src, e.dst]),
    [
      ['absorb', '近战攻击', 150, 'Player-99', 'Player-98'],
      ['absorb', '冲击波', 150, 'Player-99', 'Player-98'],
    ],
  )
  assert.deepEqual(summarize(f).total, { damage: 0, heal: 0, taken: 0 })
})
test('时间窗累积数值，边界采样与匿名显示', () => {
  const f = parseLog(raidLog(), 'demo.txt').fights[0]
  assert.equal(summarize(f).total.damage, 29335)
  assert.equal(summarize(f, 0, 1).total.damage, 0)
  assert.equal(summarize(f, 2, 2.207).total.damage, 2000)
  assert.equal(summarize(f, 2, 2.208).total.damage, 2035)
  assert.equal(atOrBefore(f.events, -1), -1)
  assert.equal(atOrBefore(f.events, Infinity), f.events.length - 1)
  f.actors.push({ id: 'Player-3', kind: 'other', name: '路人', samples: [] })
  const rosterView = roster(f, true)
  assert.equal(rosterView.name('Player-3'), '其他玩家')
  assert.equal(new Set(rosterView.team.map((a) => rosterView.name(a.id))).size, 20)
})

test('不到 15 秒的未击杀，有人挨打或阵亡才算一次开怪，团队打了首领多少都不算', () => {
  const none = '0000000000000000,nil,0x80000000,0x80000000'
  const boss = 'Creature-0-1-1-1-1002-0A,"测试首领",0x10a48,0x80000000'
  const add = 'Creature-0-1-1-1-1003-0B,"小怪",0xa48,0x80000000'
  const one = 'Player-97-01,"猎人",0x514,0x80000000', two = 'Player-98-02,"坦克",0x514,0x80000000'
  const hit = (src: string, dst: string) => `SPELL_DAMAGE,${src},${dst},75,"测试射击",0x1,812,812,-1,1,0,0,0,nil,nil,nil,ST`
  const shot = hit(one, boss)
  const log = (...rows: [number, string][]) => parseLog(rows.map(([at, row]) =>
    `10/18/2026 20:00:${at.toFixed(3).padStart(6, '0')}8  ${row}`).join('\n'), 'test.txt').fights
  const start = (id = 100) => `ENCOUNTER_START,${id},"测试首领",9,20,2981`
  const end = (seconds: number, id = 100, kill = 0) => `ENCOUNTER_END,${id},"测试首领",9,20,${kill},${seconds * 1000}`
  const pull = (seconds: number, ...rows: string[]) =>
    log([0, start()], ...rows.map((row, i): [number, string] => [(i + 1) / 10, row]), [seconds, end(seconds)])[0]
  // The addon's suite holds the same pulls (tests/addon/spec-pull.lua), so that an attempt has one
  // number on both ends. An enemy's death it cannot see.
  const cases: [boolean, ...string[]][] = [
    [true, shot],
    [true, shot, shot, `UNIT_DIED,${none},${add},0`,
      `SPELL_INTERRUPT,${two},${boss},2139,"法术反制",0x40,90002,"回响",32`,
      `SPELL_DISPEL,${one},${two},1152,"纯净术",0x2,90003,"腐蚀",32,DEBUFF`,
      `SPELL_HEAL,${one},${two},2061,"快速治疗",0x2,900,900,0,0,nil`],
    [false, shot, hit(boss, two)],
    [false, shot, `SPELL_ABSORBED,${boss},${two},${one},100,"模拟护盾",2,150,340,nil`],
    [false, shot, `UNIT_DIED,${none},${two},0`],
  ]
  for (const [reset, ...rows] of cases) {
    const f = pull(8, ...rows)
    assert.equal(f.events.length, rows.length)
    assert.equal(suspectedReset(f), reset, rows.at(-1))
  }
  assert.equal(suspectedReset(pull(15, shot)), false)
  // Bosses that are fought at once hit people in the same seconds. Beside a real one a short pull is an
  // attempt, and two by mistake are two resets.
  const beside = log([0, start()], [9, hit(boss, two)], [10, start(200)], [11, shot], [12, hit(boss, two)],
    [15, end(5, 200)], [20, hit(boss, two)], [30, end(30, 100, 1)])
  const both = log([0, start()], [1, shot], [3, start(200)], [4, shot], [10, end(10)], [10.2, end(7.2, 200)])
  assert.deepEqual(beside.map((f) => [f.encounter, f.result, suspectedReset(f)]), [[100, 'kill', false], [200, 'wipe', false]])
  assert.deepEqual(both.map((f) => [f.encounter, f.result, suspectedReset(f)]), [[100, 'wipe', true], [200, 'wipe', true]])
})
