import assert from 'node:assert/strict'
import test from 'node:test'
import { roster, summarize, atOrBefore, clock, fightLength } from '../src/analysis.ts'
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
