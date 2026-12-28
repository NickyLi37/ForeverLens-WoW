import assert from 'node:assert/strict'
import test from 'node:test'
import { enemyTransfer } from '../src/addonTransfer.ts'
import { roster } from '../src/analysis.ts'
import { findEvents } from '../src/finder.ts'
import { withoutNames } from '../src/nameless.ts'
import { parseLog } from '../src/parser.ts'
import { combinedEnemies, monsterTargets, enemyBreakdown, teamProfile } from '../src/summary.ts'
import { enemyLog } from './fixture.ts'

const book = { ...parseLog(enemyLog(), 'example.txt'), file: 'example.txt' }
const [fight] = book.fights
const sum = (rows: { amount: number }[]) => rows.reduce((n, x) => n + x.amount, 0)

test('敌人明细覆盖只攻击的小怪、只受击的图腾和同名不同种的目标，匿名战报保留个体关系', () => {
  for (const f of [fight, withoutNames([book])[0].fights[0]]) {
    const r = roster(f, true)
    const all = monsterTargets(f, r)
    const split = monsterTargets(f, r, true).groups
    assert.deepEqual([all.total, all.incoming, all.other], [32415, 5655, 0])
    assert.equal(split.length, 6)
    assert.deepEqual(all.groups.map((g) => [g.key, g.ids.size, g.total, g.incoming]), [
      ['boss:91000', 1, 29335, 3500], ['add:70001', 2, 2000, 1200], ['add:70002', 1, 800, 200],
      ['add:70004', 1, 280, 0], ['add:70003', 1, 0, 755],
    ])
    assert.match(all.groups[1].name, /70001/)
    assert.match(all.groups[2].name, /70002/)
    const guards = split.filter((g) => g.npc === '70001')
    assert.deepEqual(guards.map((g) => [g.name.slice(-2), g.total, g.incoming]), [['#1', 1500, 420], ['#2', 500, 780]])
    for (const g of guards) {
      const [id] = g.ids
      assert.equal(findEvents(f, r, { kind: 'taken', src: id }).length, g.incomingHits)
      assert.equal(findEvents(f, r, { kind: 'out', dst: id }).length, g.hits)
      assert.equal(teamProfile(f, r, 'taken', g).total, g.incoming)
      assert.equal(teamProfile(f, r, 'damage', g).total, g.total)
    }
    assert.equal(combinedEnemies([all.groups[1], guards[0]], 'duplicate'), undefined)
    const adds = combinedEnemies(all.groups.filter((g) => !g.boss), 'adds')!
    assert.deepEqual([adds.ids.size, adds.total, adds.incoming, adds.first, adds.last], [5, 3080, 2155, 5.2, 5.6])
    for (const target of [adds, ...all.groups, ...split]) {
      for (const side of ['damage', 'taken'] as const) {
        const report = enemyBreakdown(f, target, side)
        for (const rows of [report.members, report.spells]) {
          assert.equal(sum(rows), side === 'damage' ? target.total : target.incoming)
          for (const row of rows) assert.equal(sum(row.parts), row.amount)
        }
      }
    }
  }
})

test('成员、宠物和技能交叉展开不重复归属，同一技能跨成员正确归并', () => {
  const r = roster(fight, true)
  const guard = monsterTargets(fight, r).groups[1]
  const dealt = enemyBreakdown(fight, guard, 'damage')
  const taken = enemyBreakdown(fight, guard, 'taken')
  assert.deepEqual(dealt.members.map((x) => [x.amount, x.pet, x.hits, x.parts.length]), [[1250, 250, 2, 2], [750, 0, 2, 1]])
  assert.equal(dealt.pet, 250)
  assert.deepEqual(taken.spells.map((x) => [x.id, x.amount, x.hits, x.peak]), [[99009, 880, 2, 780], [116, 320, 1, 320]])
  assert.equal(taken.peak, 780)
  assert.equal(taken.members[0].first, 5.2)
  const adds = combinedEnemies(monsterTargets(fight, r).groups.slice(1), 'adds')!
  const net = enemyBreakdown(fight, adds, 'taken').spells[0]
  assert.equal(net.amount, 1080)
})

test('多首领独立，环境伤害和敌对玩家承伤另计，即死与越界事件不计入命中', () => {
  const boss = fight.actors.find((a) => a.kind === 'boss')!
  const copy = { ...boss, id: 'Vehicle-0-1-2-3-91001-A', name: 'Second' }
  const hostile = { ...boss, id: 'Player-123-90', kind: 'enemy' as const }
  const incoming = fight.events.find((e) => e.taken)!
  const outgoing = fight.events.find((e) => e.damage)!
  const f = {
    ...fight,
    actors: [...fight.actors, copy, hostile],
    events: [
      { ...incoming, t: 1, src: boss.id, amount: 100 },
      { ...incoming, t: 2, src: copy.id, amount: 200 },
      { ...incoming, t: 3, src: hostile.id, amount: 300 },
      { ...incoming, t: 4, src: '', amount: 400 },
      { ...incoming, t: 5, src: copy.id, amount: 0, extra: '即死' },
      { ...outgoing, t: 6, dst: copy.id, amount: 450, shield: 125, excess: 80 },
      { ...incoming, t: 99, src: copy.id, amount: 999 },
    ],
  }
  const all = monsterTargets(f, roster(f, true))
  assert.equal(all.groups.filter((x) => x.boss).length, 2)
  assert.deepEqual([all.total, all.incoming, all.other], [450, 300, 700])
  const target = all.groups[0]
  assert.equal(target.incomingHits, 1)
  assert.equal(enemyBreakdown(f, target, 'taken').peak, 200)
  assert.equal(enemyBreakdown(f, target, 'damage').shield, 125)
})

test('将选中的单只敌人双向导入，文本默认匿名，数量与总量不符时不生成', () => {
  const r = roster(fight, true)
  const target = monsterTargets(fight, r, true).groups.find((g) => g.name.endsWith('#2'))!
  const outgoing = enemyBreakdown(fight, target, 'damage')
  const incoming = enemyBreakdown(fight, target, 'taken')
  const payload = enemyTransfer(fight, r, target, outgoing, incoming)!
  assert.match(payload, /^FLE1,模拟首领,00:00:45,31,0;E,守卫 #2,70001,1,5400,500,780;N,2,2;/)
  assert.doesNotMatch(payload, /Player-|Creature-|同名|测试甲|测试乙/)
  assert.match(payload, /;S,75,自动射击,500,0;S,99009,猛击,0,780;END$/)
  assert.match(enemyTransfer(fight, roster(fight, false), target, outgoing, incoming)!, /同名/)
  assert.doesNotMatch(enemyTransfer(fight, r, { ...target, name: '|Hbad;,\n雪' }, outgoing, incoming)!, /[|\n]|bad;/)
  assert.equal(enemyTransfer(fight, r, { ...target, total: 501 }, outgoing, incoming), undefined)
  assert.equal(enemyTransfer(fight, r, target, outgoing, { ...incoming, spells: [] }), undefined)
})
