import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { lossesOf, peopleOf, reviewRows, usesOf } from '../src/reviewUses.ts'

const starfall = 1294728, shriek = 1269546, lunarMark = 1271351, soul = 1269557
const log = (t: number, kind: EventKind, spellId: number, src: string, dst = '', amount = 0): LogEvent =>
  ({ t, kind, spellId, src, dst, amount, spell: 'Test ' + spellId })
const hit = (t: number, id: number, dst: string, src = 'boss') => log(t, 'damage', id, src, dst, 400)
const died = (t: number, dst: string) => log(t, 'death', 0, '', dst)
const crew = [...'abcdefgh']
const review = (encounter: number, events: LogEvent[]) => {
  const f: Fight = {
    id: 'run', file: 'generated', zone: 'zone', encounter, name: 'test', started: '2026-01-01',
    duration: 120, difficulty: 1, size: 8, result: 'wipe', advanced: true, events,
    actors: ['boss', 'add', ...crew].map((id): Actor => ({
      id, name: id, samples: [], kind: id === 'boss' ? 'boss' : id === 'add' ? 'enemy' : 'player',
    })),
  }
  return reviewFight(f, roster(f, true)).issues
}

test('一次技能合成一行：写几人命中、几人阵亡，展开后每人一条', () => {
  const issues = review(3341, [
    ...['a', 'b', 'c'].map((who, i) => hit(20 + i / 10, starfall, who)),
    died(20.3, 'c'),
    // The same ability twenty seconds later is another one.
    hit(40, starfall, 'a'),
  ])
  const rows = reviewRows(issues)
  assert.deepEqual(rows.map((use) => [use.kind, peopleOf(use), lossesOf(use).length]), [
    ['position', ['a', 'b', 'c'], 1],
    ['position', ['a'], 0],
  ])
  // Every member keeps the finding that a mistake is confirmed on.
  assert.deepEqual(rows[0].items.map((i) => i.focus), ['a', 'b', 'c'])
  assert.ok(rows[0].items.every((i) => issues.includes(i)))
})

test('技能行已写明的阵亡在「全部」里不再单列，「阵亡」里仍是全部', () => {
  const issues = review(3341, [hit(20, starfall, 'a'), died(20.2, 'a'), hit(50, 999, 'b'), died(50.1, 'b')])
  assert.deepEqual(reviewRows(issues).map((use) => [use.kind, use.items[0].event.t]), [
    ['position', 20], ['death', 50.1],
  ])
  assert.deepEqual(reviewRows(issues, 'death').map((use) => use.items[0].focus), ['a', 'b'])
  // Limited to what led to a death, the one that nobody died of goes.
  const more = review(3341, [hit(20, starfall, 'a'), hit(60, starfall, 'b'), died(60.1, 'b')])
  assert.deepEqual(reviewRows(more, '', true).map((use) => use.items[0].event.t), [60])
})

test('吐息扫过全场的几秒算一次，最长 6 秒；不同技能、读条和同时的两种线索各成一行', () => {
  const sweep = [0, 1.4, 2.8, 4.2, 5.6, 7]
  const issues = review(1084, sweep.map((t, i) => hit(10 + t, 1297588, crew[i])))
  assert.deepEqual(usesOf(issues).map((use) => use.items.length), [5, 1])
  const casts = review(3346, [
    ...['boss', 'add'].flatMap((src) => [log(5, 'start', shriek, src), log(7, 'cast', shriek, src)]),
    log(30, 'debuff', soul, 'boss', 'a'),
    hit(31, soul, 'c', 'a'), hit(31, soul, 'd', 'a'), hit(31.1, soul, 'd', 'b'),
  ])
  const uses = usesOf(casts)
  assert.deepEqual(uses.map((use) => [use.kind, use.items.length]), [
    ['interrupt', 1], ['interrupt', 1], ['spread', 2],
  ])
  // A splash counts whom it reached, not who carried it.
  assert.deepEqual(peopleOf(uses[2]), ['c', 'd'])
  const curses = review(3341, crew.slice(0, 3).flatMap((who, i) => [
    log(10 + i / 10, 'debuff', lunarMark, 'boss', who), hit(12 + i / 10, lunarMark, who), died(12.05 + i / 10, who),
  ]))
  assert.deepEqual(reviewRows(curses).map((use) => [use.kind, peopleOf(use).length, lossesOf(use).length]), [
    ['dispel', 3, 3],
  ])
})
