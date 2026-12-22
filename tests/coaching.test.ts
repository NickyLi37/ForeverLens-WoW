import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import {
  coaching,
  frequency,
  reminder,
  planLine,
  priority,
  type Notebook,
} from '../src/reviewMetrics.ts'
import { reviewFight } from '../src/reviewRules.ts'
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
