import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preferences } from '../src/locale.ts'
import type { Fight } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { otherHealth } from '../src/progress.ts'
import { eveningsOf, healthChanges, resultsOf, type Result } from '../src/results.ts'
import { raidLog } from './fixture.ts'

const [base] = parseLog(raidLog(20), 'simulation.txt').fights
const boss = base.actors.find((a) => a.kind === 'boss')!
const striker = base.actors.find((a) => a.kind === 'player')!
const swing = base.events.find((e) => e.damage)!
/** One pull. `bosses` maps an NPC ID to its health over time, as shares of `max`. */
function pull(started: string, bosses: Record<number, number[]>, change: Partial<Fight> = {}, max = 1000) {
  const units = Object.entries(bosses).map(([npc, shares]) => ({
    ...boss,
    id: 'Creature-0-9000-2981-10001-' + npc + '-00000000AA',
    name: '首领' + npc,
    samples: shares.map((v, t) => ({ t, hp: Math.round(v * max), max, x: 0, y: 0, facing: 0 })),
  }))
  return {
    ...base,
    id: started,
    encounter: 3490,
    mapId: 2981,
    name: '索尼娅·暗影之谷',
    result: 'wipe' as const,
    started,
    duration: 100,
    actors: [striker, ...units],
    events: units.map((u) => ({ ...swing, t: 1, src: striker.id, dst: u.id, damage: striker.id })),
    ...change,
  } as Fight
}
const sonya = 252437
const told = (logs: Result[][], encounter = 3490, en = false) =>
  eveningsOf(logs, encounter, en).map((e) => [e.date, e.pulls, e.won ?? e.left])

test('存下的结果只有首领、副本编号、时间、结果和血量，不含任何名字或完整 GUID', () => {
  const [kept] = resultsOf([pull('2026-12-24T20:10:00.000', { [sonya]: [1, 0.202] })])
  assert.deepEqual(kept, {
    encounter: 3490,
    copy: '2981-10001',
    started: '2026-12-24T20:10:00.000',
    duration: 100,
    result: 'wipe',
    bosses: [{ npc: String(sonya), low: 202, max: 1000 }],
  })
  const text = JSON.stringify(resultsOf(parseLog(raidLog(20), 'simulation.txt').fights))
  for (const { name, id } of base.actors) assert.ok(!text.includes(name) && !text.includes(id), name)
  assert.ok(!text.includes('simulation'))
})

test('小怪和疑似重置不存，击杀不写最低血量但留下生命上限', () => {
  const trash = pull('2026-12-24T20:00:00.000', { [sonya]: [1, 1] }, { result: 'pack' })
  const reset = pull('2026-12-24T20:05:00.000', { [sonya]: [1, 1] }, { duration: 2, events: [] })
  const kill = pull('2026-12-24T20:30:00.000', { [sonya]: [1, 0.5, 0] }, { result: 'kill', inferred: true })
  assert.deepEqual(
    resultsOf([trash, reset, kill]).map((r) => [r.result, r.inferred, r.bosses]),
    [['kill', true, [{ npc: String(sonya), max: 1000 }]]],
  )
})

test('每晚一格：跨过午夜仍是同一晚，取最低的一次，击杀优先', () => {
  const all = resultsOf([
    pull('2026-12-17T23:40:00.000', { [sonya]: [1, 0.6] }),
    pull('2026-12-18T00:20:00.000', { [sonya]: [1, 0.402] }),
    pull('2026-12-24T20:00:00.000', { [sonya]: [1, 0.2] }),
    pull('2026-12-24T20:10:00.000', { [sonya]: [1, 0.3] }),
    pull('2026-12-24T20:20:00.000', { [sonya]: [1, 0] }, { result: 'kill' }),
    pull('2026-12-31T20:00:00.000', { [sonya]: [] }),
  ])
  assert.deepEqual(told([all]), [
    ['2026-12-17', 2, '40.2%'],
    ['2026-12-24', 3, 'kill'],
    ['2026-12-31', 1, undefined],
  ])
  assert.deepEqual(eveningsOf([all], 3490, false).map((e) => e.done), [0.598, 1, undefined])
  assert.deepEqual(told([all], 3487), [])
})

test('别的首领也算在同一晚里，两份日志记到的同一次只数一次', () => {
  const other = pull('2026-12-24T19:00:00.000', { 1: [1, 0.5] }, { encounter: 3487 })
  const mine = pull('2026-12-24T23:10:00.000', { [sonya]: [1, 0.204] })
  // The clock of one other computer is an hour ahead, and one is half a minute off.
  const ahead = pull('2026-12-25T00:10:00.000', { [sonya]: [1, 0.202] }, { duration: 100.2 })
  const second = pull('2026-12-24T23:20:00.000', { [sonya]: [1, 0.35] }, { duration: 140 })
  const near = pull('2026-12-24T23:20:30.000', { [sonya]: [1, 0.34] }, { duration: 139 })
  const logs = [[other, mine, second], [ahead], [near]].map(resultsOf)
  assert.deepEqual(told(logs), [['2026-12-24', 2, '20.2%']])
})

test('同一份日志里的两次再像也算两次，两个人的日志先对上时钟再合并', () => {
  const at = (time: string, low: number, duration: number) =>
    pull('2026-12-24T' + time + '.000', { [sonya]: [1, low] }, { duration })
  const mine = resultsOf([
    at('21:00:00', 0.202, 304.2), at('21:12:00', 0.206, 304.6), at('22:02:00', 0.7, 90),
  ])
  assert.deepEqual(told([mine]), [['2026-12-24', 3, '20.2%']])
  // An hour later by the clock of the other player. His first record overlaps the last pull here.
  const theirs = resultsOf([
    at('22:00:00', 0.202, 304.1), at('22:12:00', 0.206, 304.5), at('23:02:00', 0.7, 90),
  ])
  assert.deepEqual(told([mine, theirs]), [['2026-12-24', 3, '20.2%']])
  assert.deepEqual(told([theirs, mine]), [['2026-12-24', 3, '20.2%']])
  // The game was started again between two pulls that are alike.
  const parts = [[at('21:00:00', 0.202, 304.2)], [at('21:40:00', 0.206, 304.6)]].map(resultsOf)
  assert.deepEqual(told(parts), [['2026-12-24', 2, '20.2%']])
  // A dungeon has its boss again on the next visit, and no kill has a lowest health.
  const kills = ['20:10:00', '20:55:00'].map((time) =>
    pull('2026-12-24T' + time + '.000', { 1: [1, 0] }, { encounter: 484, result: 'kill', duration: 41 }))
  assert.deepEqual(told([resultsOf(kills)], 484), [['2026-12-24', 2, 'kill']])
})

test('重开游戏接着刷同一个副本，每一趟都算', () => {
  // Runs of half an hour. The first kills of both logs are alike and an hour apart, as if the other
  // log came from another time zone. The second ones say that it does not.
  const runs = Object.entries({ '20:00:00': 41.2, '20:31:00': 44, '21:00:05': 41.4, '21:31:30': 38 })
    .map(([time, duration]) =>
      pull('2026-12-24T' + time + '.000', { 1: [1, 0] }, { encounter: 484, result: 'kill', duration }))
  assert.deepEqual(told([runs.slice(0, 2), runs.slice(2)].map(resultsOf), 484), [['2026-12-24', 4, 'kill']])
})

test('不同副本编号不能合并，同一场的跨时区视角只算一次，旧进度没有编号时保留独立击杀', () => {
  const [a] = resultsOf([pull('2026-12-24T20:00:00.000', { [sonya]: [1, 0] }, { result: 'kill' })])
  assert.equal(a.copy, '2981-10001')
  for (const minutes of [0, 30, 60, 90]) {
    const started = new Date(Date.parse(a.started + 'Z') + 60000 * minutes).toISOString().slice(0, -1)
    const b = { ...a, duration: a.duration + 0.2, started }
    const another = { ...b, copy: '2981-10002' }
    for (const logs of [[[a], [another]], [[another], [a]]])
      assert.deepEqual(told(logs), [['2026-12-24', 2, 'kill']])
    assert.deepEqual(told([[a], [b]]), [['2026-12-24', 1, 'kill']])
    assert.deepEqual(told([[a], [{ ...b, copy: undefined }]]), [['2026-12-24', minutes ? 2 : 1, 'kill']])
  }
})

test('同一场的明确击杀优先于推定击杀，先后顺序和第三份旧进度不影响结果', () => {
  const [win] = resultsOf([pull('2026-12-24T20:10:00.000', { [sonya]: [1, 0] }, { result: 'kill' })])
  const guess = { ...win, inferred: true as const }
  const legacy = { ...win, copy: undefined }
  for (const logs of [[[guess], [win]], [[win], [guess]], [[guess], [legacy], [win]]])
    assert.deepEqual(told(logs), [['2026-12-24', 1, 'kill']])
  assert.deepEqual(told([[guess], [legacy], [{ ...win, copy: '2981-10002' }]]), [['2026-12-24', 2, 'kill']])
})

test('时钟差得再多也按先载入的那份算晚上，几份日志的先后不影响次数', () => {
  const night = (ahead: number, count = 3) => resultsOf([1, 2, 3].slice(-count).map((n) => {
    const started = new Date(Date.UTC(2026, 11, 24, 20, 10 * n) + ahead * 1000).toISOString().slice(0, -1)
    return pull(started, { [sonya]: [1, 0.2 * n - ahead / 1e9] }, { duration: 80 * n })
  }))
  // By the clock of the second player it is the next morning. A third one only came for the last pull.
  const [own, morning, late] = [night(0), night(11 * 3600), night(30, 1)]
  for (const logs of [[own, morning], [own, late, morning], [late, own, morning]])
    assert.deepEqual(told(logs), [['2026-12-24', 3, '20.0%']])
  assert.deepEqual(told([morning, own]), [['2026-12-25', 3, '20.0%']])
  // A clock that is off by just the distance of two pulls that are alike.
  const slipped = [0, 7].map((ahead) => resultsOf(
    [[10, 300, 0.2], [17, 300.2, 0.202], [24, 180, 0.5]].map(([minute, duration, low]) =>
      pull(`2026-12-24T20:${minute + ahead}:00.000`, { [sonya]: [1, low] }, { duration })),
  ))
  assert.deepEqual(told(slipped), [['2026-12-24', 3, '20.0%']])
})

test('几个首领一起打写还剩几个，加拉里斯倒下后写卡斯里斯的血量', (t) => {
  const council = (started: string, a: number, b: number, c: number) =>
    pull(started, { 1: [1, a], 2: [1, b], 3: [1, c] }, { encounter: 3339 })
  const all = resultsOf([
    council('2026-12-16T20:00:00.000', 0.5, 0.9, 1),
    council('2026-12-23T20:00:00.000', 0, 0, 0.4),
  ])
  assert.deepEqual(told([all], 3339), [['2026-12-16', 1, '剩 3/3'], ['2026-12-23', 1, '剩 1/3']])
  assert.deepEqual(eveningsOf([all], 3339, false).map((e) => e.bar), [false, false])
  const [up, down] = [[1, 0.4], [1, 0]].map((shares, i) =>
    pull('2026-12-1' + (6 + i) + 'T20:00:00.000', { 254463: shares, 254472: i ? [1, 0.352] : [1, 1] }, {
      encounter: 3345,
    }))
  for (const f of [up, down]) f.actors[2] = { ...f.actors[2], kind: 'enemy' }
  const gharalis = resultsOf([up, down])
  assert.deepEqual(told([gharalis], 3345), [['2026-12-16', 1, '40.0%'], ['2026-12-17', 1, '卡斯里斯 35.2%']])
  t.after(() => preferences(false, false))
  preferences(true, false)
  assert.deepEqual(told([gharalis], 3345, true)[1], ['2026-12-17', 1, 'Kathris 35.2%'])
})

test('首领生命上限变了就写出每个数和从哪晚起，没变不写', () => {
  const night = (day: number, max: number, result: 'wipe' | 'kill' = 'wipe') =>
    pull('2026-12-' + day + 'T20:00:00.000', { [sonya]: [1, 0.3] }, { result }, max)
  const same = eveningsOf([resultsOf([night(10, 799954), night(17, 799954)])], 3490, false)
  assert.deepEqual(healthChanges(same), [])
  const all = resultsOf([night(10, 799954), night(17, 799954), night(24, 812000, 'kill'), night(31, 812000)])
  assert.deepEqual(
    healthChanges(eveningsOf([all], 3490, false)).map((e) => [e.date, e.health]),
    [['2026-12-10', 799954], ['2026-12-24', 812000]],
  )
})

test('两场对比：生命上限不同写两个数，几个首领只比两场都遇到的', () => {
  const at = (day: number) => '2026-12-' + day + 'T20:00:00.000'
  const before = pull(at(10), { [sonya]: [1, 0.3] }, {}, 799954)
  const kill = pull(at(24), { [sonya]: [1, 0] }, { result: 'kill' }, 720000)
  assert.deepEqual(otherHealth(before, kill), [799954, 720000])
  assert.equal(otherHealth(before, pull(at(17), { [sonya]: [1, 0.9] }, {}, 799954)), undefined)
  const [council, short] = [{ 1: [1, 0.5], 2: [1, 0.9], 3: [1, 1] }, { 1: [1, 0.5], 2: [1, 0.9] }]
  assert.equal(otherHealth(pull(at(10), council), pull(at(17), short)), undefined)
  assert.deepEqual(otherHealth(pull(at(10), council), pull(at(17), short, {}, 900)), [2000, 1800])
  // A log without health says nothing about it.
  assert.equal(otherHealth(before, pull(at(17), { [sonya]: [] })), undefined)
})
