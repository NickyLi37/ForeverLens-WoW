import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bossReading,
  bossTrace,
  candidates,
  compareAttempts,
  difference,
  duplicate,
  foldPulls,
  hotfixBetween,
  preferable,
  previousAttempt,
  recordOf,
  tracePath,
} from '../src/attempts.ts'
import { homeData } from '../src/homeData.ts'
import type { Fight } from '../src/model.ts'
import { killStats } from '../src/night.ts'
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

/** The same pull as another member logged it, by a clock that runs ahead. */
const elsewhere = (f: Fight, ahead: number, change: Partial<Fight> = {}): Fight => ({
  ...f,
  file: 'mate.txt',
  id: 'mate|' + f.id,
  recorder: f.actors.find((x) => x.kind === 'player' && x.id !== f.recorder)?.id,
  started: new Date(Date.parse(f.started + 'Z') + ahead * 1000).toISOString().slice(0, -1),
  ...change,
})
/** Another pull of the same log. */
const later = (f: Fight, seconds: number): Fight => ({
  ...elsewhere(f, seconds),
  file: f.file,
  recorder: f.recorder,
  id: f.id + seconds,
})
const trash = (f: Fight, unit: string): Fight => ({
  ...f,
  id: f.id + unit,
  encounter: 0,
  result: 'pack',
  actors: f.actors.map((x) => (x.kind === 'boss' ? { ...x, id: unit, kind: 'enemy' } : x)),
})
test('两份日志里的同一把按首领单位编号识别，时钟差很多也算；同一首领重置后再开是另一把', () => {
  for (const ahead of [0.3, 3, 47, -3 * 3600])
    for (const f of [a, b]) assert.ok(duplicate(f, elsewhere(f, ahead)), ahead + ' s')
  assert.ok(duplicate(a, elsewhere(a, 3, { result: 'partial', duration: 9 })))
  // Both pulls of the fixture are fought against one unit that never respawned.
  assert.equal(duplicate(a, elsewhere(b, 0)), false)
  assert.equal(duplicate(a, elsewhere(a, 60, { duration: 45 })), false)
  assert.equal(duplicate(a, { ...elsewhere(a, 35), file: a.file }), false)
  assert.equal(duplicate(a, elsewhere(a, 3, { encounter: 9903 })), false)
  assert.equal(duplicate(a, elsewhere(a, 3, { difficulty: a.difficulty + 1 })), false)
  assert.ok(duplicate(a, elsewhere(a, 3, { difficulty: 0 })))
  // One log does not know the boss. The raid was the same at the same time.
  const vague = { actors: a.actors.filter((x) => x.kind !== 'boss') }
  for (const ahead of [20, -20]) assert.ok(duplicate(a, elsewhere(a, ahead, vague)), ahead + ' s')
  assert.equal(duplicate(a, elsewhere(a, 47, vague)), false)
  assert.equal(duplicate(a, elsewhere(a, 20, { actors: [] })), false)
})
const death = (t: number, dst: string) => ({ t, src: '', dst, kind: 'death' as const, spell: '死亡' })
/** Member number n falls at second t, or nobody at all. */
const falls = (f: Fight, ...list: [n: number, t: number][]): Fight => ({
  ...f,
  events: [
    ...f.events.filter((e) => e.kind !== 'death'),
    ...list.map(([n, t]) => death(t, f.actors[n].id)),
  ],
})
test('同一首领活着重置后又灭一次，时长相同也不算同一把：看谁在第几秒倒下，或另一场给出的时差', () => {
  const [first, second] = [falls(a, [1, 9], [2, 20], [3, 28]), falls(a, [1, 21], [4, 25], [3, 28])]
  // Two of the three who fell in the mate's log fell at the same second in this one.
  assert.ok(duplicate(first, elsewhere(falls(a, [1, 9.4], [2, 20.3], [5, 30]), 95)))
  assert.equal(duplicate(first, elsewhere(second, 95)), false)
  assert.equal(duplicate(first, elsewhere(second, 5)), false)
  const quiet = falls(a)
  assert.equal(duplicate(quiet, elsewhere(quiet, 95)), false)
  assert.ok(duplicate(quiet, elsewhere(quiet, 20)), 'two attempts do not overlap')
  assert.ok(duplicate(quiet, elsewhere(quiet, 95), 95_000))
  assert.equal(duplicate(quiet, elsewhere(quiet, 20), -75_000), false)

  const count = (mine: Fight[], theirs: Fight[]) =>
    foldPulls([
      { file: a.file, fights: mine },
      { file: 'mate.txt', fights: theirs },
    ]).fights.length
  assert.equal(count([quiet], [elsewhere(quiet, 95)]), 2)
  assert.equal(count([first], [elsewhere(second, 95)]), 2)
  // A second attempt as far apart, or a kill, shows that only the clocks differ.
  const again = later(quiet, 95)
  assert.equal(count([quiet, again], [quiet, again].map((f) => elsewhere(f, 3600))), 2)
  assert.equal(count([quiet, b], [elsewhere(quiet, 3600), elsewhere(b, 3600)]), 2)
  // One log missed the first attempt, the other one the second.
  assert.equal(count([quiet, b], [elsewhere(again, 3600), elsewhere(b, 3600)]), 3)
})
test('小怪战要有同一个敌人且时间相符，两台电脑的时差可另行给出', () => {
  const pack = trash(a, 'Creature-1')
  assert.ok(duplicate(pack, elsewhere(pack, 3, { duration: 12 })))
  assert.equal(duplicate(pack, elsewhere(trash(a, 'Creature-2'), 3)), false)
  assert.equal(duplicate(pack, elsewhere(pack, 180)), false)
  assert.ok(duplicate(pack, elsewhere(pack, 180), 180_000))
  assert.equal(duplicate(pack, a), false)
  // An enemy dies once, so its death tells whatever the clocks say.
  const dead = { ...pack, events: [death(9, 'Creature-1')] }
  assert.ok(duplicate(dead, elsewhere(dead, 7200)))
})
/** Three pulls of one log, each against a boss that respawned. */
const evening = [a, a, b].map((f, i) => ({
  ...later(f, i * 300),
  actors: f.actors.map((x) => (x.kind === 'boss' ? { ...x, id: x.id + i } : x)),
  events: f.events.map((e) => (e.dst === boss.id ? { ...e, dst: e.dst + i } : e)),
}))
test('截断的片段和半路开始的记录不另算，时钟不同也一样', () => {
  const count = (...rest: Fight[]) =>
    foldPulls([
      { file: a.file, fights: evening },
      { file: 'mate.txt', fights: rest.map((f) => elsewhere(f, 120)) },
    ]).fights.length
  const early = evening[0].events.filter((e) => e.t < 12)
  assert.equal(count({ ...evening[0], result: 'partial', duration: 12, events: early }), 3)
  // Logging began in the middle of the kill, so that log has no marker for it.
  const actors = evening[2].actors.map((x) =>
    x.kind === 'boss' ? { ...x, kind: 'enemy' as const } : x,
  )
  assert.equal(count({ ...evening[2], result: 'pack', encounter: 0, actors }), 3)
})
test('同一个人掉线重开后的下一把不会和断掉的那把并在一起，时间也不挪动', () => {
  // The game stopped in the middle of the pull. The boss was reset alive, so its unit is the same.
  const cut: Fight = { ...a, result: 'partial', duration: 12, events: a.events.filter((e) => e.t < 12) }
  const next = elsewhere(a, 360, { recorder: a.recorder })
  const both = (theirs: Fight) => foldPulls([
    { file: a.file, fights: [cut] },
    { file: theirs.file, fights: [theirs] },
  ]).fights.map((f) => [f.file, f.started])
  assert.ok(a.recorder)
  assert.deepEqual(both(next), [['mate.txt', next.started], [a.file, a.started]])
  // Of two members, one lost the connection. Then it is one pull, and only the clocks differ.
  assert.deepEqual(both(elsewhere(a, 360)), [['mate.txt', a.started]])
})
test('战斗按第一份日志的时钟排列和显示', () => {
  const thin = (f: Fight) => ({ ...f, events: f.events.filter((e, i) => i % 2 || e.kind === 'death') })
  // Each log is the fuller one for some pulls, and the mate's clock runs an hour ahead.
  const mine = [thin(evening[0]), evening[1], evening[2]]
  const theirs = [evening[0], thin(evening[1]), thin(evening[2])].map((f) => elsewhere(f, 3600))
  const logs = [
    { file: a.file, fights: mine },
    { file: 'mate.txt', fights: theirs },
  ]
  const { fights, find, time } = foldPulls(logs)
  assert.deepEqual(fights.map((f) => [f.file, f.started]).reverse(), [
    ['mate.txt', evening[0].started],
    [a.file, evening[1].started],
    [a.file, evening[2].started],
  ])
  // The same object every time, and the way back to the record of the log.
  assert.equal(foldPulls(logs).find(mine[0].id), find(theirs[0].id))
  assert.equal(recordOf(find(mine[0].id)!), theirs[0])
  assert.equal(recordOf(mine[1]), mine[1])
  assert.equal(time('mate.txt', theirs[1].started), mine[1].started)
  assert.equal(time(a.file, mine[1].started), mine[1].started)
  // Whoever is loaded first gives the time.
  assert.deepEqual(
    foldPulls([logs[1], logs[0]]).fights.map((f) => f.started),
    theirs.map((f) => f.started).reverse(),
  )
  // A third log that shares nothing with the first is compared by way of the second.
  const far = { ...elsewhere(evening[0], -7200), file: 'third.txt', id: 'third' }
  const chain = foldPulls([
    { file: a.file, fights: mine.slice(1) },
    logs[1],
    { file: far.file, fights: [far] },
  ])
  assert.equal(chain.fights.length, 3)
  assert.equal(chain.time(far.file, far.started), evening[0].started)
})
test('下过判断的记录不被另一份更完整的日志顶替', () => {
  const thin = { ...a, events: a.events.slice(200) }
  const logs = [
    { file: a.file, fights: [thin] },
    { file: 'mate.txt', fights: [elsewhere(a, 3600)] },
  ]
  assert.equal(foldPulls(logs).fights[0].file, 'mate.txt')
  assert.deepEqual(foldPulls(logs, (f) => f === thin).fights, [thin])
  assert.equal(foldPulls(logs, (f) => f === thin).find(logs[1].fights[0].id), thin)
})
test('保留更完整的一份：有结束标记，其次推定，再看坐标和记录条数', () => {
  const inferred = { ...b, inferred: true as const }
  const partial = { ...b, result: 'partial' as const }
  const flat = { ...b, advanced: false }
  const short = { ...b, events: b.events.slice(9) }
  for (const [x, y] of [
    [b, inferred],
    [inferred, partial],
    [partial, { ...b, duration: 0 }],
    [short, flat],
    [b, short],
  ]) {
    assert.equal(preferable(x, y), true)
    assert.equal(preferable(y, x), false)
  }
})
test('多份日志只在合并处去重一次，主页、尝试次数和对比口径一致', () => {
  const mine = [trash(a, 'Creature-1'), a, { ...b, result: 'partial' as const, duration: 20 }]
  const later = trash(b, 'Creature-2')
  // The other log joined after the trash, saw the kill, and went on alone.
  const theirs = [a, b, trash(a, 'Creature-1'), later].map((f) => elsewhere(f, 47))
  const { fights, find } = foldPulls([
    { file: a.file, fights: mine },
    { file: 'mate.txt', fights: theirs },
  ])
  assert.deepEqual(new Set(fights.map(recordOf)), new Set([mine[0], mine[1], theirs[1], theirs[3]]))
  assert.equal(recordOf(find(mine[2].id)!), theirs[1])
  assert.equal(find(theirs[0].id), a)
  assert.equal(find('nothing'), undefined)
  const home = homeData(fights.map((f) => ({ ...f, encounter: f.encounter && 3346 })))
  assert.deepEqual([home.pulls, home.kills, home.packs], [2, 1, 2])
  const { list, duplicates } = candidates(a, fights)
  assert.deepEqual([list.length, duplicates], [1, 0])
  // A few rows more or less must not move an evening from one log to the other.
  const whole = [a, b].map((f) => elsewhere(f, 2))
  const thin = [a, b].map((f) => ({ ...f, events: f.events.slice(5) }))
  const kept = foldPulls([
    { file: a.file, fights: thin },
    { file: 'mate.txt', fights: whole },
  ]).fights
  assert.deepEqual(new Set(kept), new Set(thin))
})
test('两个首领同时开打时都取自同一份日志，两台电脑的时钟差几毫秒也不重复计入', () => {
  // The second boss joins ten seconds in. From there on both pulls hold the same events.
  const joined: Fight = {
    ...b,
    id: b.id + 'joined',
    encounter: 9903,
    started: new Date(Date.parse(b.started + 'Z') + 10000).toISOString().slice(0, -1),
    duration: b.duration - 10,
    actors: b.actors.map((x) => (x.kind === 'boss' ? { ...x, id: 'Creature-9' } : x)),
    events: b.events.filter((e) => e.t >= 10).map((e) => ({ ...e, t: e.t - 10 })),
  }
  // Each log has gaps in the pull that the other one holds whole.
  const thin = (f: Fight) => ({ ...f, events: f.events.filter((_, i) => i % 3) })
  const damage = killStats([b]).damage
  assert.ok(damage)
  for (const ahead of [0, 0.001, 0.3, 2.4]) {
    const mine = [b, thin(joined)]
    const theirs = [thin(b), joined].map((f) => elsewhere(f, ahead))
    const logs = [
      { file: b.file, fights: mine },
      { file: 'mate.txt', fights: theirs },
    ]
    const { fights } = foldPulls(logs)
    assert.deepEqual(fights.map(recordOf), [mine[1], mine[0]], ahead + ' s')
    assert.equal(killStats(fights).damage, damage, ahead + ' s')
    // A ruling still holds its record, and with it the other pull of that log.
    const held = foldPulls(logs, (f) => f === theirs[0]).fights
    assert.deepEqual(new Set(held.map((f) => f.file)), new Set(['mate.txt']))
    // Where only one log holds both, it speaks for both, though the other tells more of one.
    const half = foldPulls([{ file: b.file, fights: [thin(b), joined] }, { file: 'mate.txt', fights: [elsewhere(b, ahead)] }])
    assert.deepEqual(new Set(half.fights.map((f) => f.file)), new Set([b.file]))
  }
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

const at = (id: string, minute: number, more = {}) => ({
  ...b,
  id,
  started: '2026-01-02T00:' + String(minute).padStart(2, '0') + ':00.000',
  ...more,
})
test('上一次尝试取同首领中时间在前的最近一次，第一次和小怪没有', () => {
  const all = [
    at('first', 5),
    at('second', 12),
    at('another boss', 14, { encounter: b.encounter + 1 }),
    at('unfinished', 15, { duration: 0 }),
    at('third', 16),
    at('fourth', 21),
  ]
  const before = (id: string) => previousAttempt(all.find((f) => f.id === id)!, all)?.id
  assert.equal(before('first'), undefined)
  assert.equal(before('second'), 'first')
  assert.equal(before('third'), 'second')
  assert.equal(before('fourth'), 'third')
  assert.equal(previousAttempt({ ...b, result: 'pack' }, all), undefined)
})
test('两场之间首领有热修时写明改了什么，同一侧和别的首领不写', () => {
  const on = (day: string, encounter = 3345): Fight => ({
    ...a, id: day, encounter, started: '2026-12-' + day + 'T21:00:00.000',
  })
  for (const [x, y] of [['15', '18'], ['17', '16']])
    assert.match(hotfixBetween(on(x), on(y))![0], /恶臭瘴气每 2 秒/)
  assert.equal(hotfixBetween(on('10'), on('16')), undefined)
  assert.equal(hotfixBetween(on('17'), on('24')), undefined)
  assert.equal(hotfixBetween(on('15', 3346), on('18', 3346)), undefined)
})
test('不足 15 秒的未击杀不拿来对比，断掉的记录和别的难度没有更合适的才用', () => {
  const wipe = { result: 'wipe' }
  const long = at('long', 0, { ...wipe, duration: 200 })
  const reset = at('reset', 5, { ...wipe, duration: 1.2 })
  const last = at('last', 8, { ...wipe, duration: 240 })
  const before = (f: typeof b, ...others: (typeof b)[]) => previousAttempt(f, [...others, f])?.id
  assert.equal(before(last, long, reset), 'long')
  assert.equal(before(last, reset), undefined)
  assert.equal(before(reset, long), undefined)
  // Somebody fell in this one, so it counts as a pull. It is still too short to learn from.
  const short = at('short', 6, { ...wipe, duration: 14.9 })
  assert.ok(short.events.some((e) => e.kind === 'death'))
  assert.equal(before(last, long, short), 'long')
  assert.equal(before(last, short), undefined)
  assert.equal(before(short, long), undefined)
  assert.equal(before(last, at('enough', 6, { ...wipe, duration: 15 })), 'enough')
  assert.equal(candidates(last, [long, short, last]).reference, long)
  // Without the button the comparison opens with the nearest pull. A reset comes last there too.
  assert.equal(candidates(last, [long, reset, last]).reference, long)
  const cut = at('cut', 6, { result: 'partial', duration: 23 })
  const other = at('other', 7, { ...wipe, duration: 90, difficulty: b.difficulty + 1 })
  assert.equal(before(last, long, cut, other), 'long')
  assert.equal(before(last, cut, other), 'other')
  assert.equal(before(last, cut), 'cut')
  // A dungeon boss can fall this fast.
  assert.equal(before(last, at('kill', 3, { duration: 12 })), 'kill')
})
