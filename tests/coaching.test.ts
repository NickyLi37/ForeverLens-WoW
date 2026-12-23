import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { foldPulls, recordOf } from '../src/attempts.ts'
import {
  byPriority,
  coaching,
  frequency,
  hasRuling,
  notes,
  reminder,
  planLine,
  priority,
  type Notebook,
} from '../src/reviewMetrics.ts'
import { guideFor } from '../src/guidebook.ts'
import { heldNote, reviewFight } from '../src/reviewRules.ts'
import { controlAuras } from '../src/controlAuras.ts'
import { packDecisions, restoreDecisions } from '../src/reviewArchive.ts'
import type { Fight, LogEvent, Actor, EventKind } from '../src/model.ts'

const log = (
  t: number,
  kind: EventKind,
  spellId: number,
  src = 'boss',
  dst = '',
  amount = 0,
): LogEvent => ({ t, kind, spellId, src, dst, amount, spell: 'Test ' + spellId })
const hit = (t: number, id: number, dst: string, src = 'boss') =>
  log(t, 'damage', id, src, dst, 400)
const died = (t: number, dst: string) => log(t, 'death', 0, '', dst)
const data = (encounter: number, events: LogEvent[]): Fight => ({
  id: 'run',
  file: 'generated',
  zone: 'zone',
  encounter,
  name: 'test',
  started: '2026-01-01',
  duration: 80,
  difficulty: 1,
  size: 5,
  result: 'wipe',
  actors: ['boss', 'add', 'a', 'b', 'c', 'd', 'e'].map(
    (id): Actor => ({
      id,
      name: id,
      kind: id === 'boss' ? 'boss' : id === 'add' ? 'enemy' : 'player',
      samples: [],
    }),
  ),
  events,
  advanced: true,
})
function review(f: Fight) {
  return reviewFight(f, roster(f, true))
}

test('连续地板伤害合并，致命末次伤害只关联一次，不把他人的阵亡算到个人', () => {
  const f = data(3340, [
    hit(2, 1272606, 'a'),
    hit(3, 1272606, 'a'),
    hit(4, 1272606, 'a'),
    hit(9, 1272606, 'a'),
    hit(10, 1272606, 'a'),
    died(10.2, 'a'),
    died(11, 'b'),
  ])
  const result = coaching(f, [f], review(f))
  const m = result.members[0]
  assert.deepEqual(m.totals, {
    count: 2,
    hits: 5,
    losses: 1,
    damage: 2000,
    affected: 1,
    confirmed: 0,
  })
  assert.deepEqual([result.involved, result.repeat, result.members[1].totals.count], [1, 1, 0])
  assert.equal(priority(m, false), '关联阵亡')
  assert.equal(result.plan.length, 1)
  assert.equal(result.plan[0].totals.losses, 1)
  assert.equal(frequency(m.skills[0], false), '1 / 1 场')
})
test('按角色编号和机制匹配，同难度、仅此前完整尝试。已阵亡、没这技能、未来、重复导入不稀释比例', () => {
  function split(id: number, events: LogEvent[], extra: Partial<Fight> = {}): Fight {
    return {
      ...data(3487, events),
      id: 'f' + id,
      started: '2026-01-01T10:0' + id + ':00.000',
      ...extra,
    }
  }
  const f = split(8, [hit(10, 1297898, 'a')])
  const earlier = split(1, [hit(12, 1297898, 'a')])
  earlier.actors[2].name = 'Before'
  const all = [
    earlier,
    split(1, [hit(12, 1297898, 'a')], { id: 'other copy', started: '2026-01-01T10:01:00.140' }),
    split(2, [died(3, 'a'), hit(7, 1297898, 'b')]),
    split(3, [hit(11, 1297898, 'b')]),
    split(4, [hit(4, 1297905, 'b')]),
    split(5, [hit(10, 1297898, 'a')], { difficulty: 2 }),
    split(6, [hit(10, 1297898, 'a')], { result: 'partial' }),
    split(7, [hit(21, 1297898, 'a')], { encounter: 3341 }),
    f,
    split(9, [hit(8, 1297898, 'a')]),
  ]
  const c = coaching(f, all, review(f))
  assert.equal(c.pulls, 5)
  assert.equal(c.repeat, 1)
  assert.equal(c.members[0].attendance, 5)
  assert.equal(frequency(c.members[0].skills[0], false), '2 / 3 场 · 67%')
  assert.deepEqual(
    c.members[0].skills[0].timeline?.map((p) => p.rows.length),
    [1, 0, 1],
  )
  assert.equal(c.members[0].personalDamage, 400)
  assert.equal(c.members[0].damageTaken, 400)
  assert.equal(priority(c.members[0], false), '跨场重复')
  const notice = reminder(c.members[0], f, roster(f, true), false)
  assert.match(notice, /队员 01/)
  assert.doesNotMatch(notice, /Before|Player-/)
  assert.match(notice, /对面墙/)
})
test('漏断和驱散先归团队，尝试不等于漏断，只有手动指定和确认才计入个人', () => {
  const f = data(3346, [
    log(1, 'start', 1269546),
    log(1.5, 'cast', 1766, 'c', 'boss'),
    log(2, 'cast', 1269546),
    hit(2.1, 1269546, 'a'),
    log(4, 'start', 1269546),
    { ...log(5, 'interrupt', 1766, 'c', 'boss'), extraId: 1269546 },
    log(6, 'debuff', 1289435, 'boss', 'b'),
    log(16, 'debuff', 1289434, 'boss', 'b'),
  ])
  const d = review(f)
  const book: Notebook = new WeakMap()
  book.set(f, { 0: { assigned: 'a' }, 1: { verdict: 'confirmed' } })
  const base = coaching(f, [f], d, book)
  assert.equal(base.current.length, 0)
  const kick = base.plan.find((p) => p.casts)!
  assert.deepEqual([kick.casts, kick.attempts, kick.rows.length], [2, 1, 1])
  assert.match(planLine(kick, f, true), /1\/2/)
  book.set(f, {
    0: { assigned: 'c', verdict: 'confirmed' },
    1: { assigned: 'a', verdict: 'confirmed' },
  })
  const marked = coaching(f, [f], d, book)
  assert.equal(marked.totals.confirmed, 2)
  assert.equal(marked.members[1].totals.count, 0)
  assert.equal(marked.members[2].totals.count, 1)
  assert.equal(marked.members[2].skills[0].opportunities, undefined)
  assert.equal(coaching(f, [f], d, new WeakMap()).totals.confirmed, 0)
})
test('集中掉血按原始命中去重、六秒区间不重叠，忽略无关伤害和单人受伤', () => {
  const f = data(3487, [
    hit(1, 1297898, 'a'),
    hit(1.5, 1297898, 'b'),
    hit(2, 1234, 'c'),
    died(2.2, 'b'),
    hit(8, 1297898, 'a'),
    hit(10, 1297898, 'c'),
    hit(16, 1297898, 'a'),
  ])
  const d = review(f)
  const clue = d.issues.find((i) => i.kind === 'position')!
  d.issues.push({ ...clue, kind: 'raid', focus: undefined })
  const c = coaching(f, [f], d)
  assert.deepEqual(
    c.windows.map((w) => [w.first, w.affected, w.damage, w.losses]),
    [
      [1, 2, 800, 1],
      [8, 2, 800, 0],
    ],
  )
  const cleared: Notebook = new WeakMap([
    [f, Object.fromEntries(d.issues.map((_, i) => [i, { verdict: 'excused' }]))],
  ])
  const excused = coaching(f, [f], d, cleared)
  assert.equal(excused.actions.length, 0)
  assert.equal(excused.windows.length, 0)
  assert.ok(excused.plan.length)
})
test('仅在本机存档中保存分工和判定，重排、跨场或旧版数据不误配', () => {
  const f = data(3346, [log(1, 'start', 1269546), log(2, 'cast', 1269546), hit(2.1, 1269546, 'b')])
  const books = [{ fights: [f] }]
  const index: Notebook = new WeakMap([[f, { 0: { assigned: 'a', verdict: 'confirmed' } }]])
  const saved = packDecisions(books, index)
  assert.equal(saved.length, 1)
  assert.doesNotMatch(JSON.stringify(books), /assigned|confirmed|decision/)
  const restored: Notebook = new WeakMap()
  const copy = structuredClone(books)
  const cloned = copy[0].fights[0]
  restoreDecisions(copy, JSON.parse(JSON.stringify(saved)), restored)
  assert.deepEqual(restored.get(cloned), index.get(f))
  cloned.events.unshift(log(0.2, 'start', 1269546), log(0.8, 'cast', 1269546))
  restoreDecisions(copy, saved, restored)
  assert.equal(restored.get(cloned)?.[1]?.assigned, 'a')
  assert.equal(restored.get(cloned)?.[0], undefined)
  for (const mutate of [
    (x: Fight) => (x.id = 'different'),
    (x: Fight) => (x.events.at(-1)!.t += 0.1),
    (x: Fight) => (x.actors = x.actors.filter((a) => a.id !== 'a')),
  ]) {
    const tmp = structuredClone(books)
    const ff = tmp[0].fights[0]
    mutate(ff)
    restoreDecisions(tmp, saved, restored)
    restoreDecisions(tmp, undefined, restored)
    assert.equal(restored.has(ff), false)
  }
})
test('判定记在日志自己的记录上，按另一份日志的时钟显示时照样看得到、存得下', () => {
  const at = (f: Fight, id: string, started: string): Fight => ({ ...f, id, file: 'mate', started })
  const f = data(3346, [log(1, 'start', 1269546), log(2, 'cast', 1269546), hit(2.1, 1269546, 'b')])
  const kill = { ...data(3340, []), result: 'kill' as const }
  // The mate's clock runs an hour ahead, as the kill in both logs tells.
  const theirs = [at(f, 'mate 1', '2026-01-01T21:00:00.000'), at(kill, 'mate 2', '2026-01-01T21:10:00.000')]
  const mine = { ...at(kill, 'mine', '2026-01-01T20:10:00.000'), file: 'mine' }
  const logs = [
    { file: 'mine', fights: [mine] },
    { file: 'mate', fights: theirs },
  ]
  const shown = foldPulls(logs).find('mate 1')!
  assert.equal(shown.started, '2026-01-01T20:00:00.000')
  notes.set(recordOf(shown), { 0: { assigned: 'a', verdict: 'confirmed' } })
  assert.deepEqual([hasRuling(theirs[0]), hasRuling(theirs[1])], [true, false])
  assert.equal(coaching(shown, [shown], review(shown)).totals.confirmed, 1)
  assert.equal(packDecisions(logs).length, 1)
  // Taken back again.
  notes.set(recordOf(shown), { 0: { assigned: '', verdict: 'check' } })
  assert.equal(hasRuling(theirs[0]), false)
})
test('追踪光线、坦克可能承受的机制与无前置证据的友伤需先核实。正常处理可撤销', () => {
  const f = data(3490, [hit(1, 1310753, 'a'), hit(2, 1310753, 'a'), hit(11, 1305053, 'a')])
  const d = review(f)
  const book: Notebook = new WeakMap([[f, { 1: { verdict: 'excused' } }]])
  const x = coaching(f, [f], d, book)
  assert.deepEqual([x.totals.count, x.team.count, x.excused, x.raw[0].contextual], [0, 2, 1, true])
  book.delete(f)
  assert.equal(coaching(f, [f], d, book).totals.count, 1)
  const splash = data(3346, [hit(2, 1269557, 'b', 'a')])
  assert.equal(coaching(splash, [splash], review(splash)).totals.count, 0)
  const traced = data(3346, [
    log(2, 'debuff', 1269555, 'boss', 'a'),
    hit(3, 1269557, 'b', 'a'),
    hit(3, 1269557, 'c', 'a'),
  ])
  assert.equal(coaching(traced, [traced], review(traced)).members[0].totals.affected, 2)
})
test('带混沌烙印的坦克踩到自己带出的火先核实，没带烙印的人照常计入', () => {
  for (const brand of [1290793, 1290792]) {
    const f = data(3339, [
      log(10, 'debuff', brand, 'boss', 'a'),
      hit(11.6, 1313148, 'a'),
      hit(11.7, 1313148, 'b'),
      hit(13.1, 1313148, 'a'),
      hit(13.2, 1313148, 'b'),
      log(18, 'remove', brand, 'boss', 'a'),
      // The brand is gone, so this fire is one he should have left.
      hit(22, 1313148, 'a'),
      hit(23.5, 1313148, 'a'),
    ])
    const d = review(f)
    const c = coaching(f, [f], d)
    assert.deepEqual(
      c.raw.map((x) => [x.issue.focus, x.contextual, x.owner]),
      [
        ['a', true, undefined],
        ['b', false, 'b'],
        ['a', false, 'a'],
      ],
    )
    assert.deepEqual([c.involved, c.team.count, c.members[0].totals.count], [2, 3, 1])
    // The leader can still rule on it, and then the tank's own card applies.
    const book: Notebook = new WeakMap([[f, { 0: { verdict: 'confirmed' } }]])
    const ruled = coaching(f, [f], d, book).members[0]
    assert.equal(ruled.totals.count, 2)
    assert.match(reminder(ruled, f, roster(f, true), false), /带着首领沿场边走/)
    // Everyone else is told about the fire, not how to walk the boss.
    const notice = reminder(c.members[1], f, roster(f, true), false)
    assert.match(notice, /邪能火焰会在地上留 40 秒/)
    assert.doesNotMatch(notice, /首领沿场边/)
    assert.match(reminder(c.members[1], f, roster(f, true), true), /Walk around the patches/)
    // The call for the whole team covers both roles.
    assert.match(planLine(c.plan[0], f, false), /带着首领沿场边走.*其他人不踩火/)
  }
})
test('被恐惧、定身或昏迷时挨的打先核实，控制结束 1.5 秒后的照常计入', () => {
  const roar = (t: number, dst: string) => ({
    ...log(t, 'debuff', 22686, 'boss', dst),
    spell: '低沉咆哮',
  })
  const over = (t: number, dst: string) => log(t, 'remove', 22686, 'boss', dst)
  const f = data(1084, [
    ...['a', 'b', 'c', 'e'].map((id) => roar(10, id)),
    hit(12, 15847, 'a'),
    hit(12, 15847, 'd'),
    died(12.5, 'e'),
    ...['a', 'b', 'c'].map((id) => over(14, id)),
    hit(15.4, 15847, 'b'),
    hit(15.6, 15847, 'c'),
    hit(16, 15847, 'e'),
    // The breath disorients whoever it hits. He was still free when it did.
    log(30, 'debuff', 1297589, 'boss', 'a'),
    hit(30, 1297588, 'a'),
    // A fear without a logged end does not last for the rest of the pull.
    roar(40, 'b'),
    hit(60, 15847, 'b'),
  ])
  const c = coaching(f, [f], review(f))
  const rows = c.raw.filter((x) => x.issue.kind === 'position')
  assert.deepEqual(
    rows.map((x) => [x.issue.event.t, x.issue.focus, x.contextual, x.owner]),
    [
      [12, 'a', true, undefined],
      [12, 'd', false, 'd'],
      [15.4, 'b', true, undefined],
      [15.6, 'c', false, 'c'],
      [16, 'e', false, 'e'],
      [30, 'a', false, 'a'],
      [60, 'b', false, 'b'],
    ],
  )
  const [during, , after] = rows.map((x) => x.issue)
  assert.equal(heldNote(during.held!, false), '当时被低沉咆哮恐惧')
  assert.equal(heldNote(during.held!, true), 'Feared by Bellowing Roar at the time')
  assert.equal(heldNote(after.held!, false), '低沉咆哮的恐惧刚结束 1.4 秒')
  assert.equal(during.evidence[0], during.held!.aura)
  // It stays with the team, and the leader can still rule on it.
  assert.equal(c.plan.find((p) => p.key === 'position|15847')!.rows.length, 6)
  const book: Notebook = new WeakMap([[f, { 0: { verdict: 'confirmed' } }]])
  assert.equal(coaching(f, [f], review(f), book).raw[0].owner, 'a')
})
test('能行动时的命中够一条记录就计入本人。带着减益的人被控，波及也先核实', () => {
  const burn = (...at: number[]) =>
    data(3339, [
      log(10, 'debuff', 1313153, 'boss', 'a'),
      ...at.map((t) => hit(t, 1313148, 'a')),
      log(20, 'remove', 1313153, 'boss', 'a'),
    ].sort((x, y) => x.t - y.t))
  const owners = (f: Fight) =>
    coaching(f, [f], review(f))
      .raw.filter((x) => x.issue.kind !== 'death')
      .map((x) => x.owner)
  // Fel Fire needs two hits. One of them while rooted leaves a single one he could avoid.
  assert.deepEqual(owners(burn(12, 13.5)), [undefined])
  assert.deepEqual(owners(burn(21, 22.5)), [undefined])
  assert.deepEqual(owners(burn(21, 22.5, 24)), [undefined, 'a'])
  // Two free hits on either side of the root are too far apart for one.
  assert.deepEqual(owners(burn(9.5, 11, 13, 15, 17, 19, 21, 22)), [undefined])
  const splash = (...extra: LogEvent[]) =>
    data(3346, [
      log(2, 'debuff', 1269555, 'boss', 'a'),
      ...extra,
      hit(3, 1269557, 'b', 'a'),
    ])
  assert.deepEqual(owners(splash()), ['a'])
  assert.deepEqual(owners(splash(log(2.5, 'debuff', 1294620, 'boss', 'a'))), [undefined])
  assert.deepEqual(owners(splash(log(2.5, 'debuff', 1294620, 'boss', 'b'))), ['a'])
  // The victim casts this stun on himself, so the log files it as a buff. The splash of the
  // same moment came before it.
  assert.deepEqual(owners(splash(log(2.5, 'buff', 1269557, 'a', 'a'))), [undefined])
  assert.deepEqual(owners(splash(log(2.97, 'buff', 1269557, 'a', 'a'))), ['a'])
})
test('德利纳尔放时间停止时全团昏迷，站在水池里的人不算失误', () => {
  const team = ['a', 'b', 'c', 'd', 'e']
  const f = data(3487, [
    ...team.map((id) => ({ ...log(20, 'debuff', 1297966, 'boss', id), spell: '时间停止' })),
    ...[21, 22, 23].map((t) => hit(t, 1297905, 'a')),
    ...team.map((id) => log(32, 'remove', 1297966, 'boss', id)),
    hit(40, 1297905, 'b'),
  ])
  const c = coaching(f, [f], review(f))
  assert.deepEqual(
    c.raw.map((x) => [x.issue.focus, x.owner]),
    [
      ['a', undefined],
      ['b', 'b'],
    ],
  )
  assert.equal(heldNote(c.raw[0].issue.held!, false), '当时被时间停止击晕')
})
test('先踩进去再被定住：本人只计能走开时的命中，之后的命中和阵亡另成一条待核实', () => {
  const f = data(3490, [
    hit(10, 1305343, 'a'),
    log(10.5, 'debuff', 1305350, 'boss', 'a'),
    ...[11, 12, 13, 14].map((t) => hit(t, 1305343, 'a')),
    hit(14.99, 1305343, 'a'),
    died(15, 'a'),
  ])
  const c = coaching(f, [f], review(f))
  const [own, caught] = c.raw.filter((x) => x.issue.kind === 'position')
  assert.deepEqual([own.owner, own.issue.hits.map((h) => h.t)], ['a', [10]])
  assert.deepEqual([own.issue.held, own.issue.deaths], [undefined, []])
  assert.deepEqual([caught.owner, caught.contextual, caught.issue.event.t], [undefined, true, 11])
  assert.equal(caught.issue.held!.aura.spellId, 1305350)
  assert.equal(caught.issue.deaths.length, 1)
  const [a] = c.members
  assert.deepEqual([a.totals.count, a.totals.hits, a.totals.damage, a.totals.losses], [1, 1, 400, 0])
  // The team keeps all of it, each hit once.
  assert.deepEqual([c.team.hits, c.team.damage, c.team.losses], [6, 2400, 1])
})
test('控制技能表：每个编号只归一类，已知的首领控制都在，施法者自己的引导不算', () => {
  const ids = Object.values(controlAuras).flat()
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.length > 800)
  const known: Partial<Record<keyof typeof controlAuras, number[]>> = {
    fear: [22686, 1269585, 1294620],
    root: [1305350, 1313153, 1301177, 1269767, 1250381, 1292098],
    stun: [1287735, 1269877, 1294353, 1295983, 1308190, 1334278, 16104, 1297966, 1269557],
    disorient: [1297589],
    charm: [1289434, 1292375, 1292376],
  }
  for (const [kind, list] of Object.entries(known))
    for (const id of list) assert.ok(controlAuras[kind as 'fear'].includes(id), kind + ' ' + id)
  for (const own of [1258974, 1270498, 1291019]) assert.ok(!ids.includes(own), String(own))
})
test('恶臭瘴气前两跳躲不开，第 4.2 秒后仍波及队友才计入本人，热修前后的日志都适用', () => {
  const carry = (...ticks: number[]) =>
    data(3345, [
      log(10, 'debuff', 1298627, 'boss', 'a'),
      ...ticks.map((t) => hit(10 + t, 1298630, 'b', 'a')),
    ])
  const owners = (f: Fight) => coaching(f, [f], review(f)).raw.map((x) => x.owner)
  assert.deepEqual(owners(carry(1.5)), [undefined])
  assert.deepEqual(owners(carry(1.5, 3)), [undefined])
  assert.deepEqual(owners(carry(2)), [undefined])
  assert.deepEqual(owners(carry(2, 4)), [undefined])
  assert.deepEqual(owners(carry(2, 4, 4.2)), [undefined])
  assert.deepEqual(owners(carry(2, 4, 4.25)), ['a'])
  assert.deepEqual(owners(carry(2, 4, 6)), ['a'])
  assert.deepEqual(owners(carry(1.5, 3, 4.5)), ['a'])
  // The client writes ticks a few milliseconds late. One walk stays one record.
  assert.deepEqual(owners(carry(2.004, 4.011, 6.013, 8.02, 10.021)), ['a'])
  // The two early ticks stay with the team when he walks clear and comes back later.
  assert.deepEqual(owners(carry(1.5, 6)), [undefined, 'a'])
  // It never expires, so a splash long after the debuff still belongs to the carrier.
  assert.deepEqual(owners(carry(12)), ['a'])
  const washed = carry(1.5, 9)
  washed.events.splice(2, 0, log(13, 'remove', 1298627, 'boss', 'a'))
  assert.deepEqual(owners(washed), [undefined, undefined])
  // The card is about the game as it is now.
  const card = guideFor(3345)!.mechanics!.find((m) => m.ids?.includes(1298630))!
  assert.match(card.what[0], /每 2 秒/)
  assert.match(card.what[1], /every 2 seconds/)
})
test('投掷巨石计入被撞的人，2 秒内连续命中只算一次', () => {
  const pull = (n: number, events: LogEvent[]): Fight => {
    const f = data(3339, events)
    f.actors.push({ id: 'rock', name: 'Boulder', kind: 'other', samples: [] })
    return { ...f, id: 'f' + n, started: '2026-01-01T10:0' + n + ':00.000' }
  }
  const f = pull(2, [
    hit(20, 1291088, 'a', 'rock'),
    hit(21.8, 1291088, 'a', 'rock'),
    died(21.9, 'a'),
    hit(24, 1291088, 'a', 'rock'),
  ])
  // The boulder is not marked as hostile, and some rows have no source at all.
  const before = pull(1, [hit(20, 1291088, 'b', 'rock'), hit(60, 1291088, 'c', '')])
  const c = coaching(f, [before, f], review(f))
  assert.deepEqual(
    c.raw.filter((x) => x.issue.kind === 'position').map((x) => [x.owner, x.issue.hits.length]),
    [
      ['a', 2],
      ['a', 1],
    ],
  )
  assert.equal(c.members[0].totals.losses, 1)
  // He was alive when the boulder rolled in the earlier pull and was not hit.
  assert.equal(frequency(c.members[0].skills[0], false), '1 / 2 场 · 50%')
  assert.match(planLine(c.plan[0], f, false), /看到读条就横移/)
})
test('成员按关联阵亡、跨场重复、本场次数排序，其余保持名单顺序', () => {
  const at = (n: number, events: LogEvent[]): Fight => ({
    ...data(3340, events),
    id: 'f' + n,
    started: '2026-01-01T10:0' + n + ':00.000',
  })
  const burn = (t: number, dst: string) => [hit(t, 1272606, dst), hit(t + 1, 1272606, dst)]
  const before = at(1, burn(5, 'c'))
  const f = at(2, [
    ...burn(2, 'b'),
    ...burn(6, 'c'),
    ...burn(10, 'd'),
    died(11.2, 'd'),
    ...burn(20, 'e'),
    ...burn(30, 'e'),
  ])
  const c = coaching(f, [before, f], review(f))
  assert.deepEqual(
    c.members.map((m) => m.id),
    ['a', 'b', 'c', 'd', 'e'],
  )
  assert.deepEqual(
    [...c.members].sort(byPriority).map((m) => m.id),
    ['d', 'c', 'e', 'b', 'a'],
  )
})
test('首轮减员后缓过来，过半减员晚一分钟以上时另给时间，标题仍取首轮', () => {
  const fall = (second: number, back = true) => {
    const f = data(3340, [
      died(10, 'a'),
      died(12, 'b'),
      ...(back ? [log(30, 'resurrect', 0, 'c', 'a'), log(31, 'resurrect', 0, 'c', 'b')] : []),
      died(second - 2, 'a'),
      died(second - 1, 'c'),
      died(second, 'd'),
    ])
    const d = review(f)
    return { later: coaching(f, [f], d).later, wave: d.cause?.cluster.map((x) => x.death.t) }
  }
  assert.deepEqual(fall(73), { later: 73, wave: [10, 12] })
  assert.equal(fall(72).later, undefined)
  // Never recovered: the third death already takes half of the group.
  assert.equal(fall(74, false).later, 73)
  const lone = data(3340, [died(10, 'a'), died(75, 'b'), died(79, 'c')])
  assert.deepEqual(review(lone).cause?.cluster.length, 2)
  assert.equal(coaching(lone, [lone], review(lone)).later, undefined)
  // Half of an even group is not more than half of it.
  const six = (...events: LogEvent[]) => {
    const f = data(3340, [died(5, 'a'), died(6, 'b'), ...events])
    f.actors.push({ id: 'f', name: 'f', kind: 'player', samples: [] })
    const { late, later } = coaching(f, [f], review(f))
    return { late, later }
  }
  assert.deepEqual(six(died(68, 'c'), died(75, 'd')), { late: 68.5, later: 75 })
  assert.deepEqual(six(died(20, 'c'), died(75, 'd')), { late: 20.5, later: 75 })
  assert.deepEqual(six(died(68, 'c')), { late: 68.5, later: undefined })
})
test('没有复活记录但又开始施法的人算站起来了，牧师的救赎之魂不算', () => {
  const later = (cast: number) => {
    const f = data(3340, [
      died(5, 'a'),
      died(6, 'b'),
      log(cast, 'cast', 10917, 'a', 'c'),
      died(68, 'c'),
      died(70, 'd'),
    ])
    return coaching(f, [f], review(f)).later
  }
  assert.equal(later(19), 68)
  assert.equal(later(22), 70)
})
test('半团阵亡后的收尾不自动计入。不同尝试和复活不共用判定', () => {
  const f = data(3341, [died(1, 'c'), died(1, 'd'), died(2, 'e'), hit(5, 1294728, 'b')])
  const d = review(f),
    c = coaching(f, [f], d)
  assert.equal(c.raw.at(-1)?.late, true)
  assert.equal(c.involved, 0)
  const g = data(3341, [
    died(1, 'c'),
    died(1, 'd'),
    log(1.5, 'resurrect', 0, 'a', 'd'),
    died(2, 'e'),
    hit(5, 1294728, 'b'),
  ])
  assert.equal(coaching(g, [g], review(g)).involved, 1)
})
