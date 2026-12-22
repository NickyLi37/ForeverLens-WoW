import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bossReading,
  bossTrace,
  candidates,
  compareAttempts,
  difference,
  tracePath,
} from '../src/attempts.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

const [a, b] = parseLog(raidLog(20), 'simulation.txt').fights

const health = (t: number, hp: number, max = 100) => ({ t, hp, max, facing: 0, x: 0, y: 0 })
const boss = a.actors.find((p) => p.kind === 'boss')!
const trace = (...samples: ReturnType<typeof health>[]) => ({
  ...a,
  actors: [{ ...boss, samples }],
})
test('首领血量按实际快照比较，拒绝多首领、单点和无连续采样的场次', () => {
  const fight = trace(health(1, 98), health(2, 90))
  assert.equal(bossTrace({ ...fight, actors: [...fight.actors, boss] }, 10), undefined)
  assert.equal(bossTrace(fight, 1), undefined)
  assert.equal(bossTrace(trace(health(1, 50), health(2, 0, 0), health(3, 101)), 10), undefined)
  assert.equal(bossTrace(trace(health(1, 90), health(7, 50)), 10), undefined)
  assert.equal(bossTrace(trace(health(3, 90), health(2, 50)), 10), undefined)
})
test('重复时刻取最后的血量，按百分比找低点，缺采样和超出范围时不补点', () => {
  const fight = trace(
    health(0.4, 99),
    health(1, 15),
    health(1, 75),
    health(10, 60, 200),
    health(11, 40),
    health(12, 0),
  )
  const data = bossTrace(fight, 11)!
  assert.equal(data.points.length, 4)
  assert.equal(bossReading(data, 0), undefined)
  assert.equal(bossReading(data, 1)?.hp, 75)
  assert.equal(bossReading(data, 2)?.hp, 75)
  assert.equal(bossReading(data, 8), undefined)
  assert.equal(bossReading(data, 11.001), undefined)
  assert.equal(data.low.t, 10)
  assert.equal(tracePath(data, 11, 500, 180).split('M').length, 3)
})
test('像素压缩保留同列内的血量突升、最低点和原始时间顺序', () => {
  const data = bossTrace(
    trace(health(0, 80), health(0.1, 55), health(0.2, 95), health(0.3, 85), health(0.4, 75)),
    1,
  )!
  assert.equal(tracePath(data, 1, 1, 100), 'M0.00 20.00L0.10 45.00L0.20 5.00L0.40 25.00')
})

test('同首领匹配排除小怪与其他首领，合并跨文件重复场次并优先完整记录', () => {
  const shorter = {
    ...b,
    id: 'truncated',
    result: 'partial' as const,
    started: b.started.replace('.000', '.400'),
    duration: 9,
  }
  const copy = { ...a, id: 'copy', file: 'copy.txt' }
  const other = { ...b, id: 'different', encounter: b.encounter + 1 }
  const pack = { ...b, id: 'pack', result: 'pack' as const }
  const missing = { ...b, id: 'empty', started: '2026-01-02T00:10:00.000', duration: 0 }
  const result = candidates(a, [a, copy, other, shorter, b, missing, pack])
  assert.equal(result.duplicates, 2)
  assert.equal(result.skipped, 1)
  assert.deepEqual(
    result.list.map((f) => f.id),
    [b.id],
  )
  assert.equal(result.reference.result, 'kill')
  assert.equal(candidates(pack, [a, b]).list.length, 0)
  assert.equal(candidates(a, [a, copy]).reference, undefined)
})
test('共同起点截断事件、承伤和减员，整场统计保留差异与匿名', () => {
  const partial = {
    ...b,
    result: 'partial' as const,
    duration: 10,
    events: b.events.filter((e) => e.t <= 10),
  }
  const aligned = compareAttempts(a, partial, true, true)
  assert.equal(aligned.first.to, 10)
  assert.equal(aligned.second.to, 10)
  assert.deepEqual(aligned.first.stats, aligned.second.stats)
  assert.equal(aligned.first.stats.taken, 300)
  assert.equal(aligned.first.stats.deaths, 0)
  assert.equal(aligned.first.stats.heal, 300)
  assert.equal(aligned.first.stats.interrupts, 1)
  assert.equal(aligned.first.stats.dispels, 1)
  assert.equal(aligned.shared, 20)
  const full = compareAttempts(a, partial, false, true)
  assert.equal(full.first.stats.taken, 3500)
  assert.equal(full.first.stats.bossDamage, 29335)
  assert.equal(full.first.stats.deaths, 1)
  assert.equal(full.first.deaths[0].name, '队员 20')
  assert.equal(full.first.deaths[0].damage, 3200)
  assert.equal(full.first.stats.mechanics, 3)
  const taken = difference(full.first, full.second, 'taken')
  assert.equal(taken[0].name, '裂地')
  assert.equal(taken[0].delta, 3200)
  assert.equal(taken[0].y, undefined)
  assert.equal(difference(full.second, full.first, 'mechanics')[0].delta, -1)
  assert.equal(difference(full.first, full.second, 'casts')[0].delta, 1)
})
test('无同首领记录时不跨副本猜测，保留不同队伍的同时开战', () => {
  const noId = { ...a, encounter: 0 }
  assert.equal(candidates(noId, [{ ...b, zone: '别的副本' }]).list.length, 0)
  assert.equal(candidates(noId, [b]).reference.id, b.id)
  const anotherRaid = {
    ...a,
    id: 'elsewhere',
    actors: a.actors.map((unit) => ({ ...unit, id: unit.id + 'x' })),
  }
  assert.equal(candidates(a, [anotherRaid]).list.length, 1)
})

test('同一时间窗口内按首领实收治疗计算净伤害，不以踩池承伤、减益或过量替代', () => {
  const boss = a.actors.find((actor) => actor.kind === 'boss')!.id
  const player = a.actors.find((actor) => actor.kind === 'player')!.id
  const event = { t: 1, src: player, dst: boss, spell: '同化', spellId: 1269558 }
  const sample = {
    ...a,
    events: [
      { ...event, kind: 'damage' as const, amount: 600, damage: player },
      { ...event, t: 2, kind: 'damage' as const, dst: player, taken: player, amount: 20 },
      { ...event, t: 3, kind: 'heal' as const, excess: 15, amount: 150 },
      { ...event, t: 4, kind: 'heal' as const, dst: player, heal: player, amount: 200 },
      { ...event, t: 6, kind: 'heal' as const, amount: 720 },
    ],
  }
  const short = { ...b, duration: 5 }
  const window = compareAttempts(sample, short, true, true).first.stats
  assert.equal(window.bossHealing, 150)
  assert.equal(window.bossNet, 450)
  assert.equal(window.heal, 200)
  assert.equal(window.taken, 20)
  assert.equal(compareAttempts(sample, short, false, true).first.stats.bossNet, -270)
})

test('对比按目标合并多波同类怪，只保留共同窗口内的伤害和同化命中', () => {
  const player = a.actors.find((actor) => actor.kind === 'player')!.id
  const spirit = (suffix: string) => 'Creature-0-1-2981-2-250111-' + suffix
  const hit = {
    t: 1,
    src: player,
    dst: spirit('1'),
    kind: 'damage' as const,
    spell: '射击',
    amount: 700,
    damage: player,
  }
  const pool = {
    t: 2,
    src: player,
    dst: player,
    kind: 'damage' as const,
    spell: '同化',
    spellId: 1269532,
    amount: 40,
    taken: player,
  }
  const first = {
    ...a,
    encounter: 3349,
    events: [
      hit,
      { ...pool, t: 1.5, kind: 'debuff' as const, amount: undefined, taken: undefined },
      pool,
      { ...hit, t: 3, dst: spirit('2') },
      { ...hit, t: 6, dst: spirit('3') },
    ],
  }
  const last = { ...b, duration: 5, encounter: 3349, events: [{ ...hit, dst: spirit('4') }] }
  const pair = compareAttempts(first, last, true, true)
  const [delta] = difference(pair.first, pair.second, 'targets')
  assert.equal(delta.delta, 700)
  assert.equal(delta.x?.value, 1400)
  assert.equal(delta.x?.targets.size, 2)
  assert.equal(delta.y?.targets.size, 1)
  assert.equal(pair.first.stats.mechanics, 1)
  assert.equal(pair.second.stats.mechanics, 0)
  assert.equal(
    compareAttempts(first, last, false, true).first.skills.targets.get(delta.key)?.value,
    2100,
  )
})
