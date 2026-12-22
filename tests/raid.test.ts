import assert from 'node:assert/strict'
import test from 'node:test'
import type { Fight, Metric } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

function total(fight: Fight, metric: Metric, player?: string) {
  return fight.events.reduce(
    (sum, e) => (e[metric] && (!player || e[metric] === player) ? sum + (e.amount ?? 0) : sum),
    0,
  )
}

for (const size of [20, 40] as const) {
  test(`合成 ${size} 人团本 · 跨日、连续开战、同名角色与宠物归属`, () => {
    const { version, fights } = parseLog(raidLog(size), 'raid.txt')
    assert.equal(version, 22)
    assert.deepEqual(
      fights.map((f) => f.result),
      ['wipe', 'kill'],
    )
    assert.notEqual(fights[0].id, fights[1].id)
    assert.equal(fights[0].started.slice(0, 19), '2026-01-01T23:59:45')
    assert.equal(fights[1].started.slice(0, 19), '2026-01-02T00:00:45')

    for (const fight of fights) {
      assert.equal(fight.zone, '模拟大厅')
      assert.equal(fight.size, size)
      assert.equal(fight.duration, 31)
      assert.equal(fight.advanced, true)
      assert.equal(fight.actors.filter((a) => a.kind === 'player').length, size)
      const namesakes = fight.actors.filter((a) => a.name.startsWith('同名'))
      assert.equal(namesakes.length, 2)
      assert.notEqual(namesakes[0].id, namesakes[1].id)
      const hunter = namesakes.find((a) => a.spec === 1485)
      const mage = namesakes.find((a) => a.spec === 1482)
      assert.ok(hunter && mage)
      assert.equal(fight.actors.find((a) => a.kind === 'pet')?.owner, hunter.id)
      assert.equal(total(fight, 'damage', hunter.id), 1535)
      assert.equal(total(fight, 'damage', mage.id), 1500)
      assert.equal(total(fight, 'damage'), size === 20 ? 29335 : 59335)
      assert.equal(total(fight, 'heal'), 300)
      assert.equal(total(fight, 'taken'), 3500)
      assert.ok(hunter.samples.some((p) => p.x === 158.93 && p.y === -78.88 && p.hp === 3200))
    }
  })
}

test('首领读条、打断、驱散与玩家死亡可在同一时间轴定位', () => {
  const fight = parseLog(raidLog(), 'raid.txt').fights[1]
  const boss = fight.actors.find((a) => a.kind === 'boss')
  const victim = fight.actors.find((a) => a.name.startsWith('队员20'))
  assert.ok(boss && victim)
  const cast = fight.events.find((e) => e.kind === 'start' && e.spell === '回响')
  assert.equal(cast?.src, boss.id)
  const interrupt = fight.events.find((e) => e.kind === 'interrupt')
  assert.equal(interrupt?.dst, boss.id)
  assert.equal(interrupt?.spell, '法术反制')
  assert.equal(interrupt?.extra, '回响')
  const dispel = fight.events.find((e) => e.kind === 'dispel')
  assert.equal(dispel?.dst, victim.id)
  assert.equal(dispel?.extra, '腐蚀')
  const death = fight.events.find((e) => e.kind === 'death' && e.dst === victim.id)
  assert.ok(cast && interrupt && dispel && death)
  assert.deepEqual(
    [cast, interrupt, dispel, death].map((e) => Math.round(e.t * 1000)),
    [4200, 5100, 9200, 17350],
  )
  assert.equal(total(fight, 'taken', victim.id), 3500)
})

test('关闭高级日志时保留团本统计与事件，不生成虚构坐标', () => {
  const { fights } = parseLog(raidLog(40, false), 'basic.txt')
  assert.equal(fights.length, 2)
  for (const fight of fights) {
    assert.equal(fight.advanced, false)
    assert.ok(fight.actors.every((a) => a.samples.length === 0))
    assert.equal(total(fight, 'damage'), 59335)
    assert.equal(total(fight, 'heal'), 300)
    assert.equal(total(fight, 'taken'), 3500)
    assert.equal(fight.events.filter((e) => e.kind === 'interrupt').length, 1)
  }
})
